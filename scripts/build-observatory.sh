#!/bin/sh
# Prepare the standalone app for Quarto's project resources.
set -eu
cd "$(dirname "$0")/.."
revision=a2c8cca08d3263dcb3d49b2787a6c71963bdfb87
output=piramid-observatory
stamp=.quarto/observatory-revision
if [ -f "$output/index.html" ] && [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$revision" ]; then
  exit 0
fi

build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT
git -C "$build_dir" init -q
git -C "$build_dir" fetch -q --depth=1 https://github.com/sergeisoly/piramid-observatory.git "$revision"
git -C "$build_dir" checkout -q --detach "$revision"
(cd "$build_dir" && npm ci --prefer-offline --no-audit --no-fund && npm run build)
mkdir -p "$output" .quarto
rsync -a --delete "$build_dir/dist/" "$output/"
printf '%s\n' "$revision" > "$stamp"
