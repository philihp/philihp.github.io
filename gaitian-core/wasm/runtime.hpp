#pragma once
// The little runtime the core needs in a browser: memory for std::vector, and nothing
// else. Maths functions (sin, pow, ...) come from JavaScript's Math as imports.
namespace wasm_rt {
// Frees everything allocated since the last reset. Every API call starts with it, so
// each call's vectors live only during that call.
void reset_heap();
}  // namespace wasm_rt
