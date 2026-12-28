package tests

import (
	"os/exec"
	"slices"
	"strings"
	"testing"
)

// Ask the Go toolchain about production dependencies, including indirect ones.
// Tests may use the synthetic catalog and fake provider; the executable may not.
func TestPackageBoundaries(t *testing.T) {
	cmd := exec.CommandContext(t.Context(), "go", "list", "-f", `{{.ImportPath}} {{join .Deps " "}}`, "./cmd/sql-learn", "./internal/...")
	cmd.Dir = ".."
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("go list: %v\n%s", err, out)
	}
	const module = "sqllearn/trainer/"
	graph := make(map[string][]string)
	for _, row := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		fields := strings.Fields(row)
		if len(fields) > 0 {
			graph[strings.TrimPrefix(fields[0], module)] = fields[1:]
		}
	}

	// Protect the data-flow boundaries, not the exact shape of every package.
	for pkg, forbidden := range map[string][]string{
		"cmd/sql-learn":    {"internal/testkit"},
		"internal/course":  {"net/http", "os/exec", "internal/profile"},
		"internal/profile": {"net/http", "internal/codex", "internal/lab"},
		"internal/tutor":   {"net/http", "internal/codex", "internal/lab"},
		"internal/codex":   {"net/http", "internal/profile", "internal/course", "internal/lab"},
		"internal/lab":     {"net/http", "internal/profile", "internal/course", "internal/codex"},
	} {
		deps, ok := graph[pkg]
		if !ok {
			t.Errorf("package %s is missing; check its boundary after a rename", pkg)
			continue
		}
		for _, dep := range forbidden {
			if slices.Contains(deps, module+dep) || slices.Contains(deps, dep) {
				t.Errorf("%s must not depend on %s, directly or transitively", pkg, dep)
			}
		}
	}
}
