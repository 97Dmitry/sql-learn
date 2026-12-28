// Package strictjson applies the same decoding policy to untrusted input from disk, HTTP and model responses.
package strictjson

import (
	"encoding/json"
	"errors"
	"io"
)

// Decode reads exactly one JSON value and rejects unknown object fields.
func Decode(r io.Reader, value any) error {
	dec := json.NewDecoder(r)
	dec.DisallowUnknownFields()
	if err := dec.Decode(value); err != nil {
		return err
	}
	if dec.Decode(new(any)) != io.EOF {
		return errors.New("unexpected data after JSON value")
	}
	return nil
}
