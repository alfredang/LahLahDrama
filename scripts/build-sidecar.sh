#!/bin/sh
# Compile the server into one program that the desktop app ships, so users do not need Node.
# Tauri says which computer it is building for; on its own, this builds for the one it runs on.
set -e
cd "$(dirname "$0")/.."
PATH="$HOME/.cargo/bin:$PATH"
triple=${TAURI_ENV_TARGET_TRIPLE:-$(rustc -vV | sed -n 's/^host: //p')}
# "baseline" also runs on older Intel and AMD processors.
case "$triple" in
  aarch64-apple-darwin) target=bun-darwin-arm64 ;;
  x86_64-apple-darwin) target=bun-darwin-x64-baseline ;;
  x86_64-pc-windows-msvc) target=bun-windows-x64-baseline ;;
  *) echo "No server build for $triple" >&2; exit 1 ;;
esac
mkdir -p src-tauri/binaries
bun build --compile --target="$target" server/main.ts --external vite --outfile "src-tauri/binaries/lahlah-server-$triple"
