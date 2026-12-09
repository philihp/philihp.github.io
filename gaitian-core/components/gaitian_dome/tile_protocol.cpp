#include "tile_protocol.hpp"

#include <algorithm>
#include <numeric>

namespace gaitian {

std::size_t longest_chain(const Frame& f) {
  return std::accumulate(f.tiles.begin(), f.tiles.end(), std::size_t{0},
                         [](std::size_t m, const auto& chain) { return std::max(m, chain.size()); });
}

namespace {

constexpr bool bit_of(std::uint16_t word, std::size_t bit) { return (word >> bit) & 1u; }

// The word for one port: the tile's value, or 0 for a padding slot.
std::uint16_t word_for(const Frame& f, std::size_t port, std::size_t slot, std::size_t channel) {
  const auto& chain = f.tiles[port];
  return slot < chain.size() ? chain[slot][channel] : 0;
}

}  // namespace

Cycle frame_cycle(const Frame& f, std::size_t length, std::size_t i) {
  const std::size_t per_channel = kBits * length;
  const std::size_t channel = kChannels - 1 - i / per_channel;
  const std::size_t within = i % per_channel;
  const std::size_t slot = length - 1 - within / kBits;  // farthest tile first
  const std::size_t bit = kBits - 1 - within % kBits;     // MSB first
  std::uint16_t bits = 0;
  for (std::size_t p = 0; p < kPorts; ++p)
    bits |= static_cast<std::uint16_t>(bit_of(word_for(f, p, slot, channel), bit) << p);
  const unsigned latch = channel == 0 ? kGlobalLatch : kDataLatch;
  return {bits, within >= per_channel - latch};
}

Cycle config_cycle(std::uint16_t config, std::size_t length, std::size_t i) {
  if (i < kEnableWriteConfig) return {0, true};
  const std::size_t j = i - kEnableWriteConfig;
  const std::size_t per_word = kBits * length;
  const std::uint16_t bits = bit_of(config, kBits - 1 - j % kBits) ? 0xFFFF : 0;
  return {bits, j >= per_word - kWriteConfig};
}

void expand_cycle(Cycle c, std::uint8_t* out) {
  if (c.idle) {
    std::fill(out, out + kSamplesPerCycle, std::uint8_t{0});
    return;
  }
  const std::uint8_t le = c.le ? kLe : 0;
  for (std::size_t k = 0; k < kPorts; ++k) {
    const std::uint8_t d = bit_of(c.bits, kShiftOrder[k]) ? kSrData : 0;
    out[2 * k] = le | d;
    out[2 * k + 1] = le | d | kSrClk;
  }
  out[2 * kPorts + 0] = le | kSrLatch;
  out[2 * kPorts + 1] = le;
  out[2 * kPorts + 2] = le | kDclk;
  out[2 * kPorts + 3] = le;
}

std::size_t segment_cycles(const Job& job, const Segment& s) {
  return 1 + (s.kind == Segment::Kind::kFrame ? frame_cycles(job.length) : config_cycles(job.length));
}

bool done(const Job& job, Cursor c) { return c.segment >= job.segments.size(); }

namespace {

Cycle cycle_at(const Job& job, Cursor c) {
  const Segment& s = job.segments[c.segment];
  if (c.cycle + 1 == segment_cycles(job, s)) return {0, false, true};
  return s.kind == Segment::Kind::kFrame ? frame_cycle(*s.frame, job.length, c.cycle)
                                         : config_cycle(s.config, job.length, c.cycle);
}

Cursor advance(const Job& job, Cursor c) {
  const bool last = c.cycle + 1 >= segment_cycles(job, job.segments[c.segment]);
  return last ? Cursor{c.segment + 1, 0} : Cursor{c.segment, c.cycle + 1};
}

}  // namespace

FillResult fill(const Job& job, Cursor at, std::uint8_t* out, std::size_t capacity) {
  std::size_t bytes = 0;
  while (!done(job, at) && bytes + kSamplesPerCycle <= capacity) {
    expand_cycle(cycle_at(job, at), out + bytes);
    bytes += kSamplesPerCycle;
    at = advance(job, at);
  }
  return {at, bytes};
}

}  // namespace gaitian
