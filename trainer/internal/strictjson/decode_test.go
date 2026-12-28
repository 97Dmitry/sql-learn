package strictjson

import (
	"strings"
	"testing"
)

func TestOneObject(t *testing.T) {
	for _, tc := range []struct {
		input string
		ok    bool
	}{
		{"{\"name\":\"два\"}\n", true},
		{`{"name":"a","extra":true}`, false},
		{`{"name":"a"} {}`, false},
		{`{"name":"a"} truncated`, false},
		{`{"name":`, false},
	} {
		var target struct{ Name string }
		err := Decode(strings.NewReader(tc.input), &target)
		if (err == nil) != tc.ok {
			t.Errorf("Decode(%q): %v", tc.input, err)
		}
	}
}
