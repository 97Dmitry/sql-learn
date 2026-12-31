// Command sql-learn runs a single-user, loopback-only SQL trainer.
package main

import (
	"context"
	"crypto/rand"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"sqllearn/trainer/internal/buildinfo"
	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/httpapi"
	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/platform"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/tutor"
)

// Vite emits a __vite-browser-external module for conditional Node imports.
//
//go:embed all:web
var web embed.FS

type options struct {
	port      uint
	data      string
	noBrowser bool
	codex     string
}

func main() {
	var opt options
	version := flag.Bool("version", false, "вывести версию и завершить работу")
	flag.UintVar(&opt.port, "port", 0, "локальный порт (0 — выбрать свободный)")
	flag.StringVar(&opt.data, "data", "", "каталог локального профиля")
	flag.BoolVar(&opt.noBrowser, "no-browser", false, "только вывести ссылку в терминал")
	flag.StringVar(&opt.codex, "codex", "codex", "путь к Codex CLI")
	flag.Parse()
	if *version {
		fmt.Println("SQL Learn", buildinfo.Version)
		return
	}
	if err := run(opt); err != nil {
		fmt.Fprintln(os.Stderr, "SQL Learn:", err)
		os.Exit(1)
	}
}

func profileDir(path string) (string, error) {
	if path == "" {
		config, err := os.UserConfigDir()
		if err != nil {
			return "", err
		}
		path = filepath.Join(config, "SQLLearn")
	}
	return filepath.Abs(path)
}

func run(opt options) error {
	files, err := fs.Sub(web, "web/dist")
	if err != nil {
		return err
	}
	base, err := course.Load(files)
	if err != nil {
		return fmt.Errorf("интерфейс не собран. Перед go build выполни npm run build: %w", err)
	}
	data, err := profileDir(opt.data)
	if err != nil {
		return err
	}
	store, err := profile.Open(data, base)
	if err != nil {
		return err
	}
	defer store.Close()
	client := codex.New(opt.codex, filepath.Join(data, "codex-home"))
	defer client.Close()
	laboratory := lab.New(data, files)
	defer laboratory.CloseSessions()

	listener, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", opt.port))
	if err != nil {
		return err
	}
	defer listener.Close()
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	api := httpapi.API{
		Store: store, Tutor: tutor.New(store, client),
		Codex: client, Lab: laboratory, Shutdown: stop,
	}
	host, token := listener.Addr().String(), fmt.Sprintf("%x", secret)
	handler := api.Handler(host, token, files)
	url := "http://" + host + "/#key=" + token
	fmt.Printf("SQL Learn  •  PostgreSQL 18\n\nОткрой локальную ссылку в браузере. Не передавай её другим.\n%s\n\nПрофиль: %s\nОставь это окно открытым. Чтобы остановить сервер, нажми Ctrl+C.\n", url, store.Path())
	if !opt.noBrowser {
		go func() {
			if err := platform.Browser(url).Run(); err != nil {
				fmt.Println("Не удалось открыть браузер. Открой ссылку выше вручную.")
			}
		}()
	}
	return serve(ctx, listener, handler)
}

func serve(ctx context.Context, listener net.Listener, handler http.Handler) error {
	srv := &http.Server{
		Handler: handler, ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 30 * time.Second, WriteTimeout: 6 * time.Minute,
		IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10,
		BaseContext: func(net.Listener) context.Context { return ctx },
	}
	result := make(chan error, 1)
	go func() { result <- srv.Serve(listener) }()
	select {
	case err := <-result:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		timeout, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		return srv.Shutdown(timeout)
	}
	return nil
}
