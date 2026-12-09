// A pin-level model of the controller's tile output path, for host tests.
//
// It is written from the hardware, not from the encoder: two 74AHCT595s wired
// as on the routed board (U1 first, U1 QH' -> U2 SER), the 595 outputs wired
// to the CH ports as the copper says, and on each port a chain of MBI5043
// shift registers that decode LE commands as the datasheet describes.
// If the encoder's bit order or latch counts are wrong, the tiles in this model
// end up with the wrong values.
#pragma once

#include <array>
#include <cstdint>
#include <vector>

#include "../components/gaitian_dome/tile_protocol.hpp"

namespace gaitian::sim {

// 595 output (QA..QH) to CH port, read from the routed board (l71d, 2026-12-04).
constexpr std::array<int, 8> kU1Port = {5, 1, 3, 7, 9, 11, 13, 15};
constexpr std::array<int, 8> kU2Port = {10, 14, 12, 8, 6, 4, 2, 0};

struct Mbi5043 {
  std::uint16_t shift = 0;
  std::array<std::uint16_t, kChannels> buffer{};
  std::array<std::uint16_t, kChannels> shown{};  // what the PWM outputs show
  std::uint16_t config = kDefaultConfig;
  int next_channel = kChannels - 1;  // buffer slot for the next data latch
  int le_edges = 0;                  // DCLK rising edges while LE high
  bool write_enabled = false;
  int global_latches = 0;
  int config_writes = 0;
  int unknown_commands = 0;

  bool sdo() const { return shift >> 15; }

  void clock(bool sdi, bool le) {
    shift = static_cast<std::uint16_t>((shift << 1) | (sdi ? 1 : 0));
    if (le) ++le_edges;
  }

  void le_fell() {
    switch (le_edges) {
      case kDataLatch:
        buffer[next_channel] = shift;
        next_channel = next_channel == 0 ? kChannels - 1 : next_channel - 1;
        break;
      case kGlobalLatch:
        buffer[next_channel] = shift;
        shown = buffer;
        next_channel = kChannels - 1;
        ++global_latches;
        break;
      case kEnableWriteConfig:
        write_enabled = true;
        break;
      case kWriteConfig:
        if (write_enabled) {
          config = shift;
          ++config_writes;
        }
        write_enabled = false;
        break;
      default:
        ++unknown_commands;
    }
    le_edges = 0;
  }
};

struct Controller {
  std::uint16_t sr = 0;      // 16-bit shift chain: bit 0 = U1 QA ... bit 15 = U2 QH
  std::uint16_t outputs = 0;  // latched 595 outputs, same bit order
  std::array<std::vector<Mbi5043>, kPorts> chains;
  std::uint8_t last = 0;

  explicit Controller(const std::array<std::size_t, kPorts>& lengths) {
    for (std::size_t p = 0; p < kPorts; ++p) chains[p].resize(lengths[p]);
  }

  bool port_level(int port) const {
    for (int q = 0; q < 8; ++q) {
      if (kU1Port[q] == port) return (outputs >> q) & 1;
      if (kU2Port[q] == port) return (outputs >> (8 + q)) & 1;
    }
    return false;
  }

  void sample(std::uint8_t s) {
    const auto rose = [&](std::uint8_t line) { return (s & line) && !(last & line); };
    const auto fell = [&](std::uint8_t line) { return !(s & line) && (last & line); };
    if (rose(kSrClk)) sr = static_cast<std::uint16_t>((sr << 1) | ((s & kSrData) ? 1 : 0));
    if (rose(kSrLatch)) outputs = sr;
    if (rose(kDclk)) {
      const bool le = s & kLe;
      for (std::size_t p = 0; p < kPorts; ++p) {
        auto& chain = chains[p];
        // Every chip shifts on the same edge: take each SDO before any chip moves.
        std::vector<bool> in(chain.size());
        for (std::size_t k = 0; k < chain.size(); ++k) in[k] = k == 0 ? port_level(static_cast<int>(p)) : chain[k - 1].sdo();
        for (std::size_t k = 0; k < chain.size(); ++k) chain[k].clock(in[k], le);
      }
    }
    if (fell(kLe))
      for (auto& chain : chains)
        for (auto& chip : chain) chip.le_fell();
    last = s;
  }

  void run(const std::uint8_t* bytes, std::size_t n) {
    for (std::size_t i = 0; i < n; ++i) sample(bytes[i]);
  }
};

}  // namespace gaitian::sim
