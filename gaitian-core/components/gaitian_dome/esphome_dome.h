// ESPHome glue for the 盖天说 dome: reads the clock and the saguaro's model noon,
// builds a frame with the pure core, and sends it to the tiles from a task on core 1.
#pragma once

#include <atomic>
#include <cstdint>
#include <string>

#include "esphome/core/component.h"
#include "esphome/core/preferences.h"
#include "esphome/components/sensor/sensor.h"
#include "esphome/components/time/real_time_clock.h"

#include "discovery.hpp"
#include "dome_frame.hpp"
#include "esphome_gpio_player.h"

namespace esphome {
namespace gaitian_dome {

enum class Mode : std::uint8_t { kSky, kSkyShifted, kManual, kTest, kOff, kMap, kCodes };

// Steps of map mode for one tile.
enum class MapStep : std::uint8_t { kFind, kFace, kRedCorner, kDirection };

constexpr std::size_t kMaxChain = 10;  // slots per port while mapping

class GaitianDome : public Component {
 public:
  // Set from YAML.
  void set_pins(uint8_t sr_data, uint8_t sr_clk, uint8_t sr_latch, uint8_t dclk, uint8_t le) {
    pins_ = {sr_data, sr_clk, sr_latch, dclk, le};
  }
  void set_time(time::RealTimeClock* t) { time_ = t; }
  void set_heat_peak_sensor(sensor::Sensor* s) { heat_peak_ = s; }
  void set_latitude(float lat) { sun_.latitude_deg = lat; }
  void set_budget_ma(float ma) { settings_.budget_milliamps = ma; }
  void set_full_power_elevation(float deg) { settings_.sky.full_power_elevation_deg = deg; }
  void set_kappa(float f) { settings_.kappa = f; }
  void set_perceptual_gamma(float g) { settings_.perceptual_gamma = g; }
  void set_white_tolerance(float duv) { settings_.white_tolerance_duv = duv; }
  void set_frame_interval_ms(uint32_t ms) { interval_ms_ = ms; }

  // Controls (from template selects and numbers in YAML, or Home Assistant).
  // Index into the mode select's options: Sky, Sky shifted, Manual, Test, Off, Map, Map codes.
  void set_mode_index(size_t i);
  void set_brightness(float b) { settings_.brightness = b; }
  void set_time_offset_hours(float h) { offset_hours_ = h; }
  void set_time_scale(float s) { time_scale_ = s; }
  void set_manual(float x, float y, float level) { manual_ = {x, y, level}; }
  void identify(int port, int position) { identify_port_ = port, identify_pos_ = position; }

  // Map mode: D-pad keys 'N', 'E', 'S', 'W', and the OLED's lines.
  void map_key(char key);
  std::string map_line(int line) const;
  int mapped_tiles() const;
  void clear_map();

  // Read by the display and sensors.
  float sun_elevation() const { return last_sun_.elevation_deg; }
  float sun_azimuth() const { return last_sun_.azimuth_deg; }
  float milliamps() const { return milliamps_; }
  int lit_tiles() const { return lit_tiles_; }
  bool has_time() const { return has_time_; }
  const char* mode_name() const;

  void setup() override;
  void loop() override;
  void dump_config() override;
  float get_setup_priority() const override { return setup_priority::HARDWARE; }

 private:
  static void output_task(void* self);
  gaitian::Frame next_frame();
  gaitian::Frame map_mode_frame();
  void rebuild_tile_map();
  void save_map();
  std::vector<std::uint16_t> mapped_slots() const;

  std::array<uint8_t, 5> pins_{15, 14, 1, 2, 12};
  time::RealTimeClock* time_{nullptr};
  sensor::Sensor* heat_peak_{nullptr};
  gaitian::SunSettings sun_;
  gaitian::DomeSettings settings_;
  gaitian::TileMap map_ = gaitian::default_tile_map();
  gaitian::GpioPlayer player_;

  Mode mode_{Mode::kSky};
  float offset_hours_{0};
  float time_scale_{1};
  struct {
    float x, y, level;
  } manual_{0.3447f, 0.3553f, 0.5f};
  int identify_port_{-1}, identify_pos_{-1};

  // The installed map: for each slot (port x position) the face (255 = none) and orientation.
  struct SavedMap {
    std::array<std::uint8_t, gaitian::kPorts * kMaxChain> face;
    std::array<std::uint8_t, gaitian::kPorts * kMaxChain> orientation;
  } saved_{};
  ESPPreferenceObject pref_;
  gaitian::TreeSession tree_{{}, kMaxChain};
  MapStep step_{MapStep::kFind};
  int face_pick_{0}, red_pick_{0};
  bool cw_pick_{true};
  uint32_t codes_start_ms_{0};

  uint32_t interval_ms_{33};
  uint32_t last_frame_ms_{0};
  uint32_t shifted_start_ms_{0};
  gaitian::SunPosition last_sun_{0, 0, 0};
  float milliamps_{0};
  int lit_tiles_{0};
  bool has_time_{false};

  // Triple buffer: the loop fills one frame, one waits in `ready_`, the output
  // task sends one (`sending_`).
  gaitian::Frame frames_[3];
  std::atomic<int> ready_{-1};
  std::atomic<int> sending_{-1};
};

}  // namespace gaitian_dome
}  // namespace esphome
