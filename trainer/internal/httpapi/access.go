package httpapi

import (
	"mime"
	"net/http"
)

// A loopback listener alone does not prevent requests from an unrelated site.
// Check the concrete host:port chosen at startup, even for static assets.
func localOnly(host string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "+
			"style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; "+
			"worker-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'")
		h.Set("Cache-Control", "no-store")
		origin := r.Header.Get("Origin")
		if r.Host != host || (origin != "" && origin != "http://"+host) {
			http.Error(w, "Только локальный доступ.", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func authenticated(token string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		site := r.Header.Get("Sec-Fetch-Site")
		if (site != "" && site != "same-origin") || token == "" || r.Header.Get("Authorization") != "Bearer "+token {
			problem(w, http.StatusUnauthorized, "Откройте ссылку из окна запущенного SQL Learn.")
			return
		}
		if r.Method == http.MethodPost {
			mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if mt != "application/json" {
				problem(w, http.StatusUnsupportedMediaType, "Ожидается JSON.")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}
