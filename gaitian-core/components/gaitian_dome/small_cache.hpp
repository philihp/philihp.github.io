#pragma once
// A small fixed-size cache: `Sets` sets of `Ways` entries, oldest entry in a set
// replaced first. No heap use, so it suits the ESP32. Not thread-safe: the frame
// builder runs on one task.

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>

namespace gaitian {

template <typename Key, typename Value, std::size_t Sets, std::size_t Ways>
class SmallCache {
 public:
  // The value for `key`: from the cache, or from make(key), which is then kept.
  template <typename Hash, typename Make>
  const Value& get(const Key& key, Hash hash, Make make) {
    auto& set = sets_[hash(key) % Sets];
    for (auto& e : set.entries)
      if (e.used && e.key == key) return e.value;
    auto& e = set.entries[set.next];
    set.next = (set.next + 1) % Ways;
    e = {true, key, make(key)};
    return e.value;
  }

 private:
  struct Entry {
    bool used = false;
    Key key{};
    Value value{};
  };
  struct Set {
    std::array<Entry, Ways> entries{};
    std::size_t next = 0;
  };
  std::array<Set, Sets> sets_{};
};

}  // namespace gaitian
