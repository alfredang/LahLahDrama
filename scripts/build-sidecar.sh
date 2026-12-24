#!/bin/sh
# Compile the server into one program that the desktop app ships, so users do not need Node.
set -e
cd "$(dirname "$0")/.."
PATH="$HOME/.cargo/bin:$PATH"
triple=$(rustc -vV | sed -n 's/^host: //p')
mkdir -p src-tauri/binaries
bun build --compile server/main.ts --external vite --outfile "src-tauri/binaries/lahlah-server-$triple"
