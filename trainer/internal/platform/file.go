// Package platform owns OS-specific process and local file operations.
package platform

import (
	"os"
	"path/filepath"
)

// WritePrivate replaces path only after a complete write and sync in the same directory.
func WritePrivate(path string, raw []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".profile-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(raw)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}
