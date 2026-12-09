#!/usr/bin/env bash
# Builds gaitian.wasm from the firmware core with the system clang and wasm-ld.
# No WASI sysroot: the core uses only header-only parts of the C++ library, a tiny
# runtime (runtime.cpp) and maths imported from JavaScript.
# usage: wasm/build.sh [out.wasm]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
core="$here/../components/gaitian_dome"
out=${1:-"$here/gaitian.wasm"}
tmp=$(mktemp -d)
gxx=$(ls -d /usr/include/c++/* | sort -V | tail -1)
ver=$(basename "$gxx")
mkdir -p "$tmp/shim/gnu" && : > "$tmp/shim/gnu/stubs-32.h"  # glibc asks for it on 32-bit targets
flags=(--target=wasm32 -std=c++17 -O2 -fno-exceptions -fno-rtti -fno-threadsafe-statics -nostdlib
       -fvisibility=hidden -isystem "$gxx" -isystem "/usr/include/x86_64-linux-gnu/c++/$ver"
       -isystem /usr/include -isystem /usr/include/x86_64-linux-gnu -isystem "$tmp/shim" -I "$core")
objs=()
for src in "$core"/{color,mixer,sky,sun,dome_frame,tile_geometry,simulate}.cpp "$here"/api.cpp "$here"/runtime.cpp; do
  obj="$tmp/$(basename "${src%.cpp}").o"
  clang++ "${flags[@]}" -c "$src" -o "$obj"
  objs+=("$obj")
done
wasm-ld --no-entry --allow-undefined --export=__wasm_call_ctors --strip-all -O2 \
  --initial-memory=$((16 << 20)) -o "$out" "${objs[@]}"
rm -rf "$tmp"
echo "$out $(wc -c < "$out") bytes"
