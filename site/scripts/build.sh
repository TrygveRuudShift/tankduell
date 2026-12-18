#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
rm -rf "$root/dist"
mkdir -p "$root/dist/server" "$root/dist/.openai"
node "$root/scripts/embed.mjs" > "$root/dist/server/index.js"
cp "$root/.openai/hosting.json" "$root/dist/.openai/hosting.json"
cp -r "$root/drizzle" "$root/dist/drizzle"
