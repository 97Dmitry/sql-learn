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

	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/platform"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/tutor"
)

// Vite emits a __vite-browser-external module for conditional Node imports.
//
//go:embed all:web
var web embed.FS

func run() error {
	port := flag.Uint("port", 0, "локальный порт (0 — выбрать свободный)")
	data := flag.String("data", "", "каталог локального профиля")
	noBrowser := flag.Bool("no-browser", false, "только вывести ссылку в терминал")
	bin := flag.String("codex", "codex", "путь к Codex CLI")
	flag.Parse()
	files, err := fs.Sub(web, "web/dist")
	if err != nil {
		return err
	}
	base, err := course.Load(files)
	if err != nil {
		return fmt.Errorf("нет сборки интерфейса, выполните npm run build перед go build: %w", err)
	}
	if *data == "" {
		config, err := os.UserConfigDir()
		if err != nil {
			return err
		}
		*data = filepath.Join(config, "SQLLearn")
	}
	*data, err = filepath.Abs(*data)
	if err != nil {
		return err
	}
	db, err := profile.Open(*data, base)
	if err != nil {
		return err
	}
	defer db.Close()
	listener, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", *port))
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
	client := codex.New(*bin, filepath.Join(*data, "codex-home"))
	app := server{
		host: listener.Addr().String(), store: db, token: fmt.Sprintf("%x", secret), stop: stop,
		reviewer: client, tutor: tutor.New(db, client),
		lab: lab.New(*data, files),
	}
	defer app.reviewer.Close()
	defer app.lab.CloseSessions()
	srv := &http.Server{
		Handler: app.handler(files), ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 30 * time.Second, WriteTimeout: 6 * time.Minute,
		IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10,
		BaseContext: func(net.Listener) context.Context { return ctx },
	}
	url := "http://" + app.host + "/#key=" + app.token
	fmt.Printf("SQL Learn  •  PostgreSQL 18\n\nВаша локальная ссылка (не передавайте её другим):\n%s\n\nПрофиль: %s\nОставьте окно открытым. Для остановки нажмите Ctrl+C.\n", url, db.Path())
	if !*noBrowser {
		go func() {
			if err := platform.Browser(url).Run(); err != nil {
				fmt.Println("Не удалось открыть браузер. Воспользуйтесь ссылкой выше.")
			}
		}()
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

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "SQL Learn:", err)
		os.Exit(1)
	}
}
