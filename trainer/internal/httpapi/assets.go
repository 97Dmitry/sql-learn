package httpapi

import (
	"io/fs"
	"net/http"
	"strings"
)

func assets(files fs.FS) http.Handler {
	public := http.FileServerFS(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}
		path := r.URL.Path
		if path != "/" && strings.HasSuffix(path, "/") {
			http.NotFound(w, r) // No directory listings.
			return
		}
		// Windows MIME registrations vary. The worker and ES modules require
		// the right types when X-Content-Type-Options is nosniff.
		switch {
		case strings.HasSuffix(path, ".wasm"):
			w.Header().Set("Content-Type", "application/wasm")
		case strings.HasSuffix(path, ".js"):
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case strings.HasSuffix(path, ".css"):
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case strings.HasSuffix(path, ".txt"):
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		case path == "/bundle/sql-learn-lab.zip":
			w.Header().Set("Content-Type", "application/zip")
			w.Header().Set("Content-Disposition", `attachment; filename="sql-learn-lab.zip"`)
		}
		public.ServeHTTP(w, r)
	})
}
