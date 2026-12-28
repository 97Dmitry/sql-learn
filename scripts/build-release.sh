#!/usr/bin/env bash
# Build exactly the files used by the package tests and GitHub Releases.
set -euo pipefail
cd -- "$(dirname -- "$0")/../trainer"
version=$(python3 ../scripts/release-version.py)
npm run build
bash ../scripts/windows-resources.sh

mkdir -p bin
for target in linux windows; do
  output=bin/sql-learn
  if [[ $target == windows ]]; then output+=.exe; fi
  CGO_ENABLED=0 GOOS=$target GOARCH=amd64 go build -trimpath -buildvcs=false \
    -ldflags="-s -w -X sqllearn/trainer/internal/buildinfo.Version=$version" \
    -o "$output" ./cmd/sql-learn
done
cp cmd/sql-learn/web/dist/bundle/sql-learn-lab.zip bin/
cd bin
# Use the same mode marker on Linux and Git Bash for Windows.
sha256sum --binary sql-learn sql-learn.exe sql-learn-lab.zip > SHA256SUMS
sha256sum --check SHA256SUMS
