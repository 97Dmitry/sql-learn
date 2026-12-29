package profile

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strconv"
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
	if saved, err := db.Save(data); err != nil || saved.Revision != 1 {
		t.Fatal(saved.Revision, err)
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

func TestCompletionCounts(t *testing.T) {
	dir, c := t.TempDir(), testkit.Catalog(t)
	db, err := Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	s := db.Read().Profile.Settings
	if s.CompletionCounts != nil {
		t.Fatal("a new profile should have no completion history")
	}
	s.FontSize = 18
	s.CompletionCounts = map[string]uint32{
		"keyword:select": 1_000_000, "keyword:end-exec": 1, "function:date_bin": 3,
		"table:academy.users": 4, "column:academy.users.user_id": 2, "column:academy.orders.user_id": 5,
	}
	if _, err := db.Save(Patch{Settings: &s, Current: "01.01.01.01"}); err != nil {
		t.Fatal(err)
	}
	db.Close()
	db, err = Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	backup := db.Read()
	if counts := backup.Profile.Settings.CompletionCounts; len(counts) != 6 || counts["column:academy.users.user_id"] != 2 ||
		counts["column:academy.orders.user_id"] != 5 || counts["keyword:select"] != 1_000_000 {
		t.Fatal("lost counts after restart", counts)
	}
	s.CompletionCounts = nil
	if _, err := db.Save(Patch{Revision: 1, Settings: &s}); err != nil {
		t.Fatal(err)
	}
	clean := db.Read()
	if clean.Profile.Settings.CompletionCounts != nil || clean.Profile.Settings.FontSize != 18 || clean.Profile.Current != "01.01.01.01" {
		t.Fatal("reset changed unrelated preferences or navigation")
	}
	if _, err := db.Save(Patch{Revision: 2, Replace: &backup.Profile}); err != nil || db.Read().Profile.Settings.CompletionCounts["function:date_bin"] != 3 {
		t.Fatal("could not import the original counts", err)
	}
}

func TestCompletionCountsValidation(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	p := NewProgress()
	full := make(map[string]uint32)
	for i := range 2048 {
		full["function:f"+strconv.Itoa(i)] = 1
	}
	p.Settings.CompletionCounts = full
	if !p.Settings.valid() {
		t.Fatal("rejected the maximum number of counters")
	}
	full["keyword:select"] = 1
	for _, counts := range []map[string]uint32{
		full, {"keyword:select": 0}, {"keyword:select": 1_000_001}, {"keyword:SELECT": 1},
		{"function:sum()": 2}, {"table:sandbox.private": 1}, {"column:academy.users": 1},
		{"column:academy.users.email.extra": 1}, {"alias:u": 3}, {"SELECT * FROM users": 1},
		{"__proto__": 1}, {"keyword:" + string(bytes.Repeat([]byte{'x'}, 64)): 1},
	} {
		p.Settings.CompletionCounts = counts
		for _, edit := range []Patch{{Settings: &p.Settings}, {Replace: &p}} {
			if _, err := db.Save(edit); !errors.Is(err, ErrInvalid) {
				t.Fatal("accepted invalid completion counts", err)
			}
		}
	}
	if db.Read().Revision != 0 {
		t.Fatal("rejected edit changed the profile")
	}
}

func TestOnlyCurrentProfileIsRead(t *testing.T) {
	dir, c := t.TempDir(), testkit.Catalog(t)
	other := filepath.Join(dir, "profile.json")
	raw := []byte("unrelated file")
	if err := os.WriteFile(other, raw, 0600); err != nil {
		t.Fatal(err)
	}
	store, err := Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	got := store.Read()
	defer store.Close()
	if got.Revision != 0 || got.Profile.Format != currentFormat || got.Profile.Current != "warmup" {
		t.Fatal("expected a new profile")
	}
	if _, err := os.Stat(store.Path()); !os.IsNotExist(err) {
		t.Fatal("premature write", err)
	}
	if _, err := store.Save(Patch{Current: "01.01.01.01"}); err != nil {
		t.Fatal(err)
	}
	if data, err := os.ReadFile(other); err != nil || !bytes.Equal(raw, data) {
		t.Fatal("unrelated file overwritten", err)
	}
}

func TestUnsupportedProfileFormats(t *testing.T) {
	for _, format := range []int{0, 1, currentFormat + 1} {
		dir, c := t.TempDir(), testkit.Catalog(t)
		s, err := Open(dir, c)
		if err != nil {
			t.Fatal(err)
		}
		p := NewProgress()
		p.Format = format
		if _, err := s.Save(Patch{Replace: &p}); !errors.Is(err, ErrInvalid) || s.Read().Revision != 0 {
			t.Fatalf("import format %d: %v", format, err)
		}
		s.Close()
		raw, err := json.Marshal(Snapshot{Revision: 1, Profile: p})
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(s.Path(), raw, 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := Open(dir, c); !errors.Is(err, ErrInvalid) {
			t.Fatalf("open format %d: %v", format, err)
		}
		if got, err := os.ReadFile(s.Path()); err != nil || !bytes.Equal(got, raw) {
			t.Fatal("unsupported file changed", err)
		}
	}
}

func TestBrokenProfileLinkIsNotAnEmptyProfile(t *testing.T) {
	dir := t.TempDir()
	if err := os.Symlink(filepath.Join(dir, "missing"), filepath.Join(dir, "profile-v2.json")); err != nil {
		t.Skip("cannot create symlink:", err)
	}
	if s, err := Open(dir, testkit.Catalog(t)); err == nil {
		s.Close()
		t.Fatal("opened an empty profile in place of a broken link")
	}
}

func TestCorruptProfileNeverOverwritten(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "profile-v2.json")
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
	if saved, err := store.Save(change); err != nil || saved.Revision != 1 {
		t.Fatalf("retry with the original revision: rev=%d err=%v", saved.Revision, err)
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
