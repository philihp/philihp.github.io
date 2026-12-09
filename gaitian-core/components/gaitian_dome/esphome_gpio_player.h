// Plays the encoder's line-state stream on the five tile-control GPIOs.
//
// Short-term approach, said plainly: version 1 sends the stream by writing the
// GPIO set/clear registers from a task on core 1, instead of I2S DMA. It sends
// exactly the bytes the host tests check, and it is simple to bring up. A frame
// for 8-tile chains takes about 7 ms of that core. If the CPU time is needed
// later, a DMA player can replace this class without touching the encoder.
#pragma once

#ifdef USE_ESP32

#include <array>
#include <cstdint>

#include "tile_protocol.hpp"

namespace gaitian {

class GpioPlayer {
 public:
  // GPIO numbers for SR_DATA, SR_CLK, SR_LATCH, DCLK, LE. All must be below 32.
  void setup(std::uint8_t sr_data, std::uint8_t sr_clk, std::uint8_t sr_latch, std::uint8_t dclk, std::uint8_t le);

  // Send `n` samples. Blocks until they are out.
  void play(const std::uint8_t* samples, std::size_t n) const;

  // Every line low (used at boot, before the first frame).
  void idle() const;

 private:
  std::uint32_t all_ = 0;
  std::array<std::uint32_t, 32> set_{};  // line-state byte (5 bits) -> pins to set
};

}  // namespace gaitian

#endif
