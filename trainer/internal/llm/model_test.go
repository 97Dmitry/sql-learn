package llm

import "testing"

func TestSelection(t *testing.T) {
	input := []Model{
		{ID: "legacy", Hidden: true},
		{ID: "ghost\n"},
		{ID: "basic", DefaultEffort: "unavailable"},
		{ID: "basic", Default: true},
		{ID: "advanced", Default: true, DefaultEffort: "high", Efforts: []Effort{
			{Effort: "low"}, {Effort: "high"}, {Effort: "high"}, {Effort: "bad choice"},
		}},
	}
	models := Available(input)
	if len(models) != 2 || models[0].Name != "basic" || len(models[1].Efforts) != 2 {
		t.Fatalf("catalog = %+v", models)
	}
	for _, tc := range []struct {
		model, effort, want, level string
		err                        error
	}{
		{"", "", "advanced", "high", nil},
		{"basic", "", "basic", "", nil},
		{"", "low", "advanced", "low", nil},
		{"advanced", "low", "advanced", "low", nil},
		{"advanced", "unknown", "", "", ErrSelection},
		{"legacy", "", "", "", ErrSelection},
		{"basic", "high", "", "", ErrSelection},
	} {
		id, effort, err := Resolve(models, tc.model, tc.effort)
		if id != tc.want || effort != tc.level || err != tc.err {
			t.Errorf("Resolve(%q, %q) = (%q, %q, %v)", tc.model, tc.effort, id, effort, err)
		}
	}
	if !ValidChoice("legacy", "high") || ValidChoice("bad name", "") || ValidChoice("", "bad choice") {
		t.Fatal("offline profile validation must check syntax only")
	}
}
