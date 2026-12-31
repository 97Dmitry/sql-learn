package httpapi

import (
	"net/http"

	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/strictjson"
)

func (api API) save(w http.ResponseWriter, r *http.Request) {
	var d profile.Patch
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, profile.SizeLimit+1024), &d) != nil {
		problem(w, 400, "Проверь формат и размер профиля. Предел составляет 48 МиБ.")
		return
	}
	saved, err := api.Store.Save(d)
	switch err {
	case nil:
		if d.Replace != nil {
			// Return precisely what this revision committed, even if another tab
			// saves a newer revision before the caller processes our reply.
			reply(w, 200, saved)
		} else {
			reply(w, 200, map[string]uint64{"revision": saved.Revision})
		}
	case profile.ErrConflict:
		problem(w, 409, "Профиль изменился в другой вкладке. Скачай копию своих изменений и обнови страницу.")
	case profile.ErrInvalid:
		problem(w, 422, "Профиль несовместим с этой версией курса.")
	case profile.ErrFull:
		problem(w, 413, "Размер профиля превышает 48 МиБ. Скачай копию и удали старые версии.")
	default:
		problem(w, 500, "Не удалось сохранить профиль. Проверь свободное место на диске и права на запись в каталог.")
	}
}
