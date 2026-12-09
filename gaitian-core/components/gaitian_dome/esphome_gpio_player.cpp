#ifdef USE_ESP32

#include "esphome_gpio_player.h"

#include <driver/gpio.h>
#include <soc/gpio_struct.h>

namespace gaitian {

void GpioPlayer::setup(std::uint8_t sr_data, std::uint8_t sr_clk, std::uint8_t sr_latch, std::uint8_t dclk,
                       std::uint8_t le) {
  const std::array<std::uint8_t, 5> pins = {sr_data, sr_clk, sr_latch, dclk, le};  // same order as Line bits
  all_ = 0;
  for (auto p : pins) {
    all_ |= 1u << p;
    gpio_reset_pin(static_cast<gpio_num_t>(p));
    gpio_set_direction(static_cast<gpio_num_t>(p), GPIO_MODE_OUTPUT);
    // Weakest drive: the clock traces are long and unterminated (design doc, risks).
    gpio_set_drive_capability(static_cast<gpio_num_t>(p), GPIO_DRIVE_CAP_0);
    gpio_set_level(static_cast<gpio_num_t>(p), 0);
  }
  for (std::uint32_t s = 0; s < set_.size(); ++s) {
    std::uint32_t m = 0;
    for (std::size_t b = 0; b < pins.size(); ++b)
      if (s & (1u << b)) m |= 1u << pins[b];
    set_[s] = m;
  }
}

void GpioPlayer::play(const std::uint8_t* samples, std::size_t n) const {
  // Set/clear registers only touch our five pins; IO16 (Ethernet oscillator)
  // and the other plain GPIOs keep their levels.
  for (std::size_t i = 0; i < n; ++i) {
    const std::uint32_t on = set_[samples[i] & 0x1F];
    GPIO.out_w1tc = all_ & ~on;
    GPIO.out_w1ts = on;
  }
}

void GpioPlayer::idle() const { GPIO.out_w1tc = all_; }

}  // namespace gaitian

#endif
