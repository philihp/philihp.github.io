#include "runtime.hpp"

#include <cstddef>
#include <cstdint>
#include <new>

// A bump allocator over a fixed arena: allocation is a pointer move, free is a no-op,
// and reset_heap() frees all at once between API calls.
namespace {
alignas(16) unsigned char g_arena[8 << 20];  // 8 MiB: a 6V dome needs well under 1 MiB per call
std::size_t g_top = 0;

void* bump(std::size_t n) {
  const std::size_t at = (g_top + 15) & ~static_cast<std::size_t>(15);
  if (at + n > sizeof g_arena) __builtin_trap();
  g_top = at + n;
  return g_arena + at;
}
}  // namespace

namespace wasm_rt {
void reset_heap() { g_top = 0; }
}  // namespace wasm_rt

void* operator new(std::size_t n) { return bump(n); }
void* operator new[](std::size_t n) { return bump(n); }
void* operator new(std::size_t n, const std::nothrow_t&) noexcept { return bump(n); }
void* operator new[](std::size_t n, const std::nothrow_t&) noexcept { return bump(n); }
void operator delete(void*) noexcept {}
void operator delete[](void*) noexcept {}
void operator delete(void*, std::size_t) noexcept {}
void operator delete[](void*, std::size_t) noexcept {}

extern "C" {
void* malloc(std::size_t n) { return bump(n); }
void free(void*) {}
void* memcpy(void* d, const void* s, std::size_t n) {
  auto* a = static_cast<unsigned char*>(d);
  const auto* b = static_cast<const unsigned char*>(s);
  while (n--) *a++ = *b++;
  return d;
}
void* memmove(void* d, const void* s, std::size_t n) {
  auto* a = static_cast<unsigned char*>(d);
  const auto* b = static_cast<const unsigned char*>(s);
  if (a < b) while (n--) *a++ = *b++;
  else for (a += n, b += n; n--;) *--a = *--b;
  return d;
}
void* memset(void* d, int c, std::size_t n) {
  auto* a = static_cast<unsigned char*>(d);
  while (n--) *a++ = static_cast<unsigned char>(c);
  return d;
}
int memcmp(const void* x, const void* y, std::size_t n) {
  const auto* a = static_cast<const unsigned char*>(x);
  const auto* b = static_cast<const unsigned char*>(y);
  for (; n--; ++a, ++b) if (*a != *b) return *a < *b ? -1 : 1;
  return 0;
}
void abort() { __builtin_trap(); }
}

namespace std {
// libstdc++ calls these on misuse (out-of-range, bad length); in the page that is a bug.
[[noreturn]] void __throw_length_error(const char*) { __builtin_trap(); }
[[noreturn]] void __throw_bad_alloc() { __builtin_trap(); }
[[noreturn]] void __throw_bad_array_new_length() { __builtin_trap(); }
[[noreturn]] void __throw_out_of_range_fmt(const char*, ...) { __builtin_trap(); }
[[noreturn]] void __throw_bad_optional_access() { __builtin_trap(); }
}  // namespace std
