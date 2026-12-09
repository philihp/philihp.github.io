// A very small test runner: TEST(name) { CHECK(cond); } and run_all().
#pragma once

#include <cstdio>
#include <functional>
#include <vector>

namespace gaitian::test {

struct Case {
  const char* name;
  std::function<void()> fn;
};

inline std::vector<Case>& cases() {
  static std::vector<Case> all;
  return all;
}

inline int& failures() {
  static int n = 0;
  return n;
}

struct Register {
  Register(const char* name, std::function<void()> fn) { cases().push_back({name, std::move(fn)}); }
};

inline int run_all() {
  int failed_cases = 0;
  for (const auto& c : cases()) {
    const int before = failures();
    c.fn();
    const bool ok = failures() == before;
    failed_cases += ok ? 0 : 1;
    std::printf("%s %s\n", ok ? "ok  " : "FAIL", c.name);
  }
  std::printf("%zu tests, %d failed\n", cases().size(), failed_cases);
  return failed_cases == 0 ? 0 : 1;
}

}  // namespace gaitian::test

#define TEST(name)                                                           \
  static void test_##name();                                                 \
  static gaitian::test::Register reg_##name(#name, test_##name);             \
  static void test_##name()

#define CHECK(cond)                                                                   \
  do {                                                                                \
    if (!(cond)) {                                                                    \
      if (gaitian::test::failures()++ < 20)                                           \
        std::printf("  %s:%d: CHECK(%s) failed\n", __FILE__, __LINE__, #cond);        \
    }                                                                                 \
  } while (0)
