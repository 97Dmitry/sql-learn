package httpapi

import (
	"net/http"

	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/strictjson"
)

func (api API) save(w http.ResponseWriter, r *http.Request) {
	var d profile.Patch
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, profile.SizeLimit+1024), &d) != nil {
		problem(w, 400, "Неверный формат сохранения или превышен предел 48 МиБ.")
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
		problem(w, 409, "Другая вкладка уже сохранила изменения. Скачайте свою копию и обновите страницу.")
	case profile.ErrInvalid:
		problem(w, 422, "Профиль несовместим с этой версией курса.")
	case profile.ErrFull:
		problem(w, 413, "Профиль больше 48 МиБ. Выгрузите копию и очистите старые версии.")
	default:
		problem(w, 500, "Не удалось записать профиль. Проверьте свободное место и права на каталог.")
	}
}
