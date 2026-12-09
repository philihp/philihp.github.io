// Host tests: encode frames and configuration writes, run the byte stream
// through the hardware model, and check what every simulated tile ends up with.
#include <cstdio>
#include <random>
#include <vector>

#include "../components/gaitian_dome/tile_protocol.hpp"
#include "check.hpp"
#include "hw_sim.hpp"

using namespace gaitian;

namespace {

std::array<std::size_t, kPorts> lengths_of(const Frame& f) {
  std::array<std::size_t, kPorts> n{};
  for (std::size_t p = 0; p < kPorts; ++p) n[p] = f.tiles[p].size();
  return n;
}

Frame random_frame(std::mt19937& rng, const std::array<std::size_t, kPorts>& lengths) {
  std::uniform_int_distribution<int> v(0, 0xFFFF);
  Frame f;
  for (std::size_t p = 0; p < kPorts; ++p) {
    f.tiles[p].resize(lengths[p]);
    for (auto& tile : f.tiles[p])
      for (auto& x : tile) x = static_cast<std::uint16_t>(v(rng));
  }
  return f;
}

// Stream a job through the model in small DMA-sized pieces.
void stream(const Job& job, sim::Controller& hw, std::size_t buffer = 4 * kSamplesPerCycle * 7) {
  std::vector<std::uint8_t> buf(buffer);
  Cursor at;
  while (!done(job, at)) {
    const auto r = fill(job, at, buf.data(), buf.size());
    hw.run(buf.data(), r.bytes);
    at = r.next;
  }
}

void check_shown(const Frame& f, const sim::Controller& hw) {
  for (std::size_t p = 0; p < kPorts; ++p)
    for (std::size_t t = 0; t < f.tiles[p].size(); ++t) {
      const auto& chip = hw.chains[p][t];
      CHECK(chip.shown == f.tiles[p][t]);
      CHECK(chip.unknown_commands == 0);
    }
}

}  // namespace

TEST(shift_order_matches_board) {
  // Every port appears once.
  std::array<int, kPorts> seen{};
  for (auto p : kShiftOrder) ++seen[p];
  for (auto n : seen) CHECK(n == 1);
}

TEST(one_tile_one_channel) {
  Frame f;
  f.tiles[0].resize(1);
  f.tiles[0][0][14] = 0x8001;  // green on CH0
  sim::Controller hw(lengths_of(f));
  stream(Job{{{Segment::Kind::kFrame, &f, 0}}, 1}, hw);
  check_shown(f, hw);
  CHECK(hw.chains[0][0].global_latches == 1);
}

TEST(each_port_alone) {
  // A single lit tile on each port in turn: catches a swapped port mapping.
  for (std::size_t port = 0; port < kPorts; ++port) {
    Frame f;
    for (auto& chain : f.tiles) chain.resize(1);
    f.tiles[port][0][0] = 0xABCD;
    sim::Controller hw(lengths_of(f));
    stream(Job{{{Segment::Kind::kFrame, &f, 0}}, 1}, hw);
    check_shown(f, hw);
  }
}

TEST(random_frames_uneven_chains) {
  std::mt19937 rng(42);
  std::uniform_int_distribution<int> len(0, 9);
  for (int round = 0; round < 25; ++round) {
    std::array<std::size_t, kPorts> lengths{};
    for (auto& n : lengths) n = static_cast<std::size_t>(len(rng));
    lengths[round % kPorts] = 9;  // at least one long chain
    const Frame f = random_frame(rng, lengths);
    sim::Controller hw(lengths);
    stream(Job{{{Segment::Kind::kFrame, &f, 0}}, longest_chain(f)}, hw);
    check_shown(f, hw);
  }
}

TEST(two_frames_in_a_row) {
  std::mt19937 rng(7);
  std::array<std::size_t, kPorts> lengths{};
  lengths.fill(8);
  const Frame a = random_frame(rng, lengths), b = random_frame(rng, lengths);
  sim::Controller hw(lengths);
  stream(Job{{{Segment::Kind::kFrame, &a, 0}, {Segment::Kind::kFrame, &b, 0}}, 8}, hw);
  check_shown(b, hw);
  CHECK(hw.chains[3][7].global_latches == 2);
}

TEST(config_write_reaches_every_tile) {
  std::mt19937 rng(3);
  std::array<std::size_t, kPorts> lengths{};
  lengths.fill(5);
  lengths[2] = 8;
  const Frame f = random_frame(rng, lengths);
  sim::Controller hw(lengths);
  const std::uint16_t cfg = 0x0238;  // gain changed, GCLK doubling on
  stream(Job{{{Segment::Kind::kConfig, nullptr, cfg}, {Segment::Kind::kFrame, &f, 0}}, 8}, hw);
  check_shown(f, hw);
  for (const auto& chain : hw.chains)
    for (const auto& chip : chain) {
      CHECK(chip.config == cfg);
      CHECK(chip.config_writes == 1);
    }
}

TEST(fill_never_splits_a_cycle) {
  Frame f;
  f.tiles[5].resize(3);
  const Job job{{{Segment::Kind::kFrame, &f, 0}}, 3};
  std::vector<std::uint8_t> buf(100);  // not a multiple of a cycle
  Cursor at;
  std::size_t total = 0;
  while (!done(job, at)) {
    const auto r = fill(job, at, buf.data(), buf.size());
    CHECK(r.bytes % kSamplesPerCycle == 0);
    CHECK(r.bytes > 0);
    total += r.bytes;
    at = r.next;
  }
  CHECK(total == (frame_cycles(3) + 1) * kSamplesPerCycle);
}

int main() { return gaitian::test::run_all(); }
