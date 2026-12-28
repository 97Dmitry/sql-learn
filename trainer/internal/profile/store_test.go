package profile

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/testkit"
)

func TestProfilePersistence(t *testing.T) {
	dir, c := t.TempDir(), testkit.Catalog(t)
	db, err := Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	if second, err := Open(dir, c); err == nil {
		second.Close()
		t.Fatal("concurrent profile lock accepted")
	}
	old := db.Read()
	data := Patch{Current: "01.01.01.01", Read: map[string]bool{"lesson.md": true},
		Tasks: map[string]*Work{"01.01.01.01": {Code: "-- ответ по-русски", History: []Version{{Kind: "save", Code: "SELECT 1"}}}}}
	if rev, err := db.Save(data); err != nil || rev != 1 {
		t.Fatal(rev, err)
	}
	if len(old.Profile.Tasks) != 0 || len(old.Profile.Read) != 0 {
		t.Fatal("read snapshot was mutated")
	}
	if _, err := db.Save(data); !errors.Is(err, ErrConflict) {
		t.Fatal("stale update accepted", err)
	}
	if _, err := db.Save(Patch{Revision: 1, Current: "../wrong"}); !errors.Is(err, ErrInvalid) {
		t.Fatal("invalid task accepted")
	}
	db.Close()
	db, err = Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	got := db.Read()
	if got.Revision != 1 || got.Profile.Tasks[got.Profile.Current].Code != "-- ответ по-русски" ||
		!got.Profile.Read["lesson.md"] || got.Profile.Tasks[got.Profile.Current].History[0].Code != "SELECT 1" {
		t.Fatal(got)
	}
	if _, err := db.Save(Patch{Revision: 1, Tasks: map[string]*Work{got.Profile.Current: nil}}); err != nil || len(db.Read().Profile.Tasks) != 0 {
		t.Fatal("could not reset a task", err)
	}
	clean := NewProgress()
	if _, err := db.Save(Patch{Revision: 2, Replace: &clean}); err != nil || len(db.Read().Profile.Read) != 0 {
		t.Fatal("could not reset profile", err)
	}
	db.Close()
}

func TestCorruptProfileNeverOverwritten(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "profile.json")
	raw := []byte(`{"profile":{"current":"warmup"}} stale`)
	if err := os.WriteFile(file, raw, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(dir, testkit.Catalog(t)); !errors.Is(err, ErrInvalid) {
		t.Fatal("invalid file was accepted", err)
	}
	if got, err := os.ReadFile(file); err != nil || !bytes.Equal(raw, got) {
		t.Fatal(err, "file changed")
	}
}

func TestFailedReplacePreservesRevisionAndCatalog(t *testing.T) {
	dir := t.TempDir()
	store, err := Open(dir, testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	// A directory at the destination forces the final rename to fail, even
	// for a privileged test runner. The temporary file can still be written.
	if err := os.Mkdir(store.Path(), 0700); err != nil {
		t.Fatal(err)
	}
	p := NewProgress()
	p.Units = []course.Unit{{ID: "P01", Kind: "lesson", Created: 1, Content: testkit.Lesson(nil)}}
	p.Current = "P01.01.01"
	change := Patch{Replace: &p}
	if _, err := store.Save(change); err == nil || errors.Is(err, ErrInvalid) {
		t.Fatalf("expected a filesystem error, got %v", err)
	}
	snap, catalog := store.Material()
	if snap.Revision != 0 || snap.Profile.Current != "warmup" || catalog.HasTask(p.Current) {
		t.Fatal("an uncommitted import was published to another tab")
	}
	if files, err := filepath.Glob(filepath.Join(dir, ".profile-*.tmp")); err != nil || len(files) != 0 {
		t.Fatal("failed commit left a temporary profile", err)
	}
	if err := os.Remove(store.Path()); err != nil {
		t.Fatal(err)
	}
	if rev, err := store.Save(change); err != nil || rev != 1 {
		t.Fatalf("retry with the original revision: rev=%d err=%v", rev, err)
	}
}

func TestRevisionStaysReadableByBrowser(t *testing.T) {
	dir, base := t.TempDir(), testkit.Catalog(t)
	store, err := Open(dir, base)
	if err != nil {
		t.Fatal(err)
	}
	store.value.Revision = maxRevision - 1
	if _, err := store.Save(Patch{Revision: maxRevision - 1}); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Save(Patch{Revision: maxRevision}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("revision outside browser integer range: %v", err)
	}
	if err := store.Close(); err != nil {
		t.Fatal(err)
	}
	reopened, err := Open(dir, base)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	if reopened.Read().Revision != maxRevision {
		t.Fatal("lost the last readable revision")
	}
}

func TestSimultaneousReplacementsCommitOneCatalog(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	start := make(chan struct{})
	results := make(chan error, 2)
	for _, id := range []string{"P01", "P02"} {
		p := NewProgress()
		p.Current = id + ".01.01"
		p.Units = []course.Unit{{ID: id, Kind: "lesson", Created: 1, Content: testkit.Lesson(nil)}}
		go func() {
			<-start
			_, err := db.Save(Patch{Revision: 0, Replace: &p})
			results <- err
		}()
	}
	close(start)
	a, b := <-results, <-results
	if a != nil {
		a, b = b, a
	}
	if a != nil || !errors.Is(b, ErrConflict) {
		t.Fatalf("expected one commit and one conflict, got %v and %v", a, b)
	}
	snap, catalog := db.Material()
	if snap.Revision != 1 || !catalog.HasTask(snap.Profile.Current) ||
		catalog.HasTask("P01.01.01") == catalog.HasTask("P02.01.01") {
		t.Fatal("profile and catalog do not describe the same revision")
	}
}
