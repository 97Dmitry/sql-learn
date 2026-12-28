#!/usr/bin/env bash
# Embed the web application's logo and version in Windows x64 builds.
set -euo pipefail
trainer=$(cd -- "$(dirname -- "$0")/../trainer" && pwd)
version=$(python3 "$trainer/../scripts/release-version.py")
converter=magick
if ! command -v magick >/dev/null; then converter=convert; fi
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
(
  cd -- "$work"
  sizes=(16 20 24 32 40 48 64 96 128 256)
  for size in "${sizes[@]}"; do
    rsvg-convert --width "$size" --height "$size" --output "$size.png" "$trainer/public/logo.svg"
  done
  "$converter" "${sizes[@]/%/.png}" -strip -alpha on -type TrueColorAlpha -depth 8 sql-learn.ico
  sed -e "s/APP_VERSION_STRING/\"$version\"/g" -e "s/APP_VERSION_NUM/${version//./,},0/g" \
    "$trainer/windows/app.rc" > app.rc
  x86_64-w64-mingw32-windres -F pe-x86-64 -O coff -i app.rc -o resource.syso
)
mv -- "$work/resource.syso" "$trainer/cmd/sql-learn/resource_windows_amd64.syso"
echo "SQL Learn $version: подготовлены ресурсы Windows x64."
