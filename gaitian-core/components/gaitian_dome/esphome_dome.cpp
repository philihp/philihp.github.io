#include "esphome_dome.h"

#include <algorithm>
#include <cmath>

#include "esphome/core/hal.h"
#include "esphome/core/log.h"

#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

namespace esphome {
namespace gaitian_dome {

static const char* const TAG = "gaitian_dome";

namespace {

constexpr uint32_t kConfigEveryMs = 5000;

gaitian::Frame blank_frame(const gaitian::TileMap& map) {
  gaitian::Frame f;
  for (std::size_t p = 0; p < gaitian::kPorts; ++p) f.tiles[p].assign(map[p].size(), gaitian::TileValues{});
  return f;
}

gaitian::Frame uniform_frame(const gaitian::TileMap& map, gaitian::Xy xy, double level, double brightness) {
  const auto m = gaitian::mix(xy, level * brightness * gaitian::full_white_lumens());
  const auto tile = gaitian::tile_values(m.levels);
  gaitian::Frame f;
  for (std::size_t p = 0; p < gaitian::kPorts; ++p) f.tiles[p].assign(map[p].size(), tile);
  return f;
}

}  // namespace

void GaitianDome::set_mode_index(size_t i) {
  constexpr Mode kOrder[] = {Mode::kSky, Mode::kSkyShifted, Mode::kManual, Mode::kTest, Mode::kOff, Mode::kMap, Mode::kCodes};
  mode_ = i < 7 ? kOrder[i] : Mode::kOff;
  shifted_start_ms_ = millis();
  codes_start_ms_ = millis();
  if (mode_ == Mode::kMap) {
    tree_ = gaitian::start_tree(kMaxChain, mapped_slots());
    step_ = MapStep::kFind;
  }
}

const char* GaitianDome::mode_name() const {
  switch (mode_) {
    case Mode::kSky: return "Sky";
    case Mode::kSkyShifted: return "Sky, shifted";
    case Mode::kManual: return "Manual";
    case Mode::kTest: return "Test";
    case Mode::kMap: return "Map";
    case Mode::kCodes: return "Map codes";
    default: return "Off";
  }
}

void GaitianDome::setup() {
  // The tile map saved in flash; the default 5 x 8 map until one is saved.
  saved_.face.fill(255);
  pref_ = global_preferences->make_preference<SavedMap>(0x6A17D0E1u);
  if (pref_.load(&saved_)) rebuild_tile_map();

  player_.setup(pins_[0], pins_[1], pins_[2], pins_[3], pins_[4]);
  player_.idle();

  // Before anything else: blank every tile and write its configuration, so no
  // tile shows data left over from before a reset.
  const gaitian::Frame blank = blank_frame(map_);
  const gaitian::Job job{{{gaitian::Segment::Kind::kConfig, nullptr, gaitian::kDefaultConfig},
                          {gaitian::Segment::Kind::kFrame, &blank, 0}},
                         std::max<std::size_t>(1, gaitian::longest_chain(blank))};
  static uint8_t buf[gaitian::kSamplesPerCycle * 64];
  for (gaitian::Cursor at; !gaitian::done(job, at);) {
    const auto r = gaitian::fill(job, at, buf, sizeof buf);
    player_.play(buf, r.bytes);
    at = r.next;
  }

  xTaskCreatePinnedToCore(&GaitianDome::output_task, "dome_out", 4096, this, 5, nullptr, 1);
}

void GaitianDome::output_task(void* arg) {
  auto* self = static_cast<GaitianDome*>(arg);
  static uint8_t buf[gaitian::kSamplesPerCycle * 64];
  uint32_t last_config = 0;
  for (;;) {
    int i = self->ready_.load();
    if (i < 0) {
      vTaskDelay(1);
      continue;
    }
    // Claim the buffer before taking it off `ready_`, so the loop never picks
    // it to write into. If the loop swapped in a newer frame meanwhile, take that.
    self->sending_ = i;
    if (!self->ready_.compare_exchange_strong(i, -1)) {
      self->sending_ = -1;
      continue;
    }
    const gaitian::Frame& f = self->frames_[i];
    gaitian::Job job{{}, std::max<std::size_t>(1, gaitian::longest_chain(f))};
    const uint32_t now = millis();
    if (now - last_config >= kConfigEveryMs) {
      job.segments.push_back({gaitian::Segment::Kind::kConfig, nullptr, gaitian::kDefaultConfig});
      last_config = now;
    }
    job.segments.push_back({gaitian::Segment::Kind::kFrame, &f, 0});
    for (gaitian::Cursor at; !gaitian::done(job, at);) {
      const auto r = gaitian::fill(job, at, buf, sizeof buf);
      self->player_.play(buf, r.bytes);
      at = r.next;
    }
    self->sending_ = -1;
  }
}

gaitian::Frame GaitianDome::next_frame() {
  switch (mode_) {
    case Mode::kOff:
      lit_tiles_ = 0, milliamps_ = 0;
      return blank_frame(map_);
    case Mode::kMap:
      return map_mode_frame();
    case Mode::kCodes: {
      // Photo codes: all slots lit for 6 s, then one frame per code bit, 6 s each, repeating.
      const int bits = gaitian::code_bits(kMaxChain);
      const int k = static_cast<int>((millis() - codes_start_ms_) / 6000) % (bits + 1);
      return k == 0 ? gaitian::map_frame(std::vector<bool>(gaitian::slot_count(kMaxChain), true), kMaxChain)
                    : gaitian::code_frame(k - 1, kMaxChain);
    }
    case Mode::kManual:
      return uniform_frame(map_, {manual_.x, manual_.y}, manual_.level, settings_.brightness);
    case Mode::kTest: {
      // One tile bright, the rest faint: walks the chains when no tile is picked.
      auto f = uniform_frame(map_, {0.3447, 0.3553}, 0.01, 1.0);
      int port = identify_port_, pos = identify_pos_;
      if (port < 0) {
        const uint32_t step = millis() / 500;
        int total = 0;
        for (const auto& c : map_) total += c.size();
        int k = total ? step % total : 0;
        for (port = 0; port < static_cast<int>(gaitian::kPorts) && k >= static_cast<int>(map_[port].size()); ++port)
          k -= map_[port].size();
        pos = k;
      }
      if (port >= 0 && port < static_cast<int>(gaitian::kPorts) && pos >= 0 &&
          pos < static_cast<int>(f.tiles[port].size()))
        f.tiles[port][pos] = gaitian::tile_values(gaitian::mix({0.3447, 0.3553}, 0.5 * gaitian::full_white_lumens()).levels);
      return f;
    }
    default:
      break;
  }

  // Sky modes need the time. Without it: a steady dim daylight until it comes.
  const ESPTime now = time_ != nullptr ? time_->utcnow() : ESPTime{};
  has_time_ = now.is_valid();
  if (!has_time_) return uniform_frame(map_, gaitian::planck_xy(5000), 0.05, settings_.brightness);

  if (heat_peak_ != nullptr && heat_peak_->has_state() && std::isfinite(heat_peak_->state))
    sun_.noon_minute_utc = static_cast<int>(heat_peak_->state);

  double minute = now.hour * 60 + now.minute + now.second / 60.0;
  if (mode_ == Mode::kSkyShifted)
    minute += offset_hours_ * 60 + (millis() - shifted_start_ms_) / 60000.0 * (time_scale_ - 1);
  minute = std::fmod(std::fmod(minute, 1440) + 1440, 1440);

  last_sun_ = gaitian::sun_now(sun_, now.day_of_year, minute);
  const auto d = gaitian::build_frame(last_sun_, map_, settings_, sun_.latitude_deg);
  milliamps_ = d.milliamps;
  lit_tiles_ = d.lit_tiles;
  return d.frame;
}

void GaitianDome::loop() {
  const uint32_t now = millis();
  if (now - last_frame_ms_ < interval_ms_) return;
  last_frame_ms_ = now;
  // A buffer that is neither waiting nor being sent.
  int w = 0;
  while (w == ready_.load() || w == sending_.load()) ++w;
  frames_[w] = next_frame();
  ready_ = w;
}

// ---- Map mode --------------------------------------------------------------------

std::vector<std::uint16_t> GaitianDome::mapped_slots() const {
  std::vector<std::uint16_t> out;
  for (std::size_t s = 0; s < saved_.face.size(); ++s)
    if (saved_.face[s] != 255) out.push_back(static_cast<std::uint16_t>(s));
  return out;
}

int GaitianDome::mapped_tiles() const { return static_cast<int>(mapped_slots().size()); }

void GaitianDome::clear_map() {
  saved_.face.fill(255);
  saved_.orientation.fill(0);
  save_map();
  map_ = gaitian::default_tile_map();
}

void GaitianDome::save_map() { pref_.save(&saved_); }

void GaitianDome::rebuild_tile_map() {
  // Each chain runs from position 0 up to the last mapped position.
  gaitian::TileMap m;
  for (std::size_t p = 0; p < gaitian::kPorts; ++p)
    for (std::size_t i = 0; i < kMaxChain; ++i) {
      const std::size_t s = p * kMaxChain + i;
      if (saved_.face[s] == 255) break;
      m[p].push_back(saved_.face[s]);
      settings_.orientation[saved_.face[s]] = saved_.orientation[s];
    }
  map_ = m;
}

gaitian::Frame GaitianDome::map_mode_frame() {
  if (step_ == MapStep::kFind && !tree_.done()) return gaitian::map_frame(tree_.lit(), kMaxChain);
  // A tile is found: only it shows its markers while you name its face and corners.
  std::vector<bool> lit(gaitian::slot_count(kMaxChain), false);
  if (const auto s = tree_.found()) lit[gaitian::index_of(*s, kMaxChain)] = true;
  return gaitian::map_frame(lit, kMaxChain);
}

void GaitianDome::map_key(char key) {
  if (mode_ != Mode::kMap) return;
  const int faces = static_cast<int>(gaitian::dome2v::kFaces);
  switch (step_) {
    case MapStep::kFind:
      if (key == 'N' || key == 'S') tree_.answer(key == 'N');  // N: your tile is lit, S: it is dark
      if (key == 'W') tree_ = gaitian::start_tree(kMaxChain, mapped_slots());  // start this tile again
      if (tree_.done()) {
        if (tree_.found()) {
          step_ = MapStep::kFace;
        } else {
          tree_ = gaitian::start_tree(kMaxChain, mapped_slots());  // nothing left: every slot is mapped
        }
      }
      break;
    case MapStep::kFace:
      if (key == 'E') face_pick_ = (face_pick_ + 1) % faces;
      if (key == 'W') face_pick_ = (face_pick_ + faces - 1) % faces;
      if (key == 'N') step_ = MapStep::kRedCorner;
      if (key == 'S') step_ = MapStep::kFind, tree_ = gaitian::start_tree(kMaxChain, mapped_slots());
      break;
    case MapStep::kRedCorner:
      if (key == 'E') red_pick_ = (red_pick_ + 1) % 3;
      if (key == 'W') red_pick_ = (red_pick_ + 2) % 3;
      if (key == 'N') step_ = MapStep::kDirection;
      if (key == 'S') step_ = MapStep::kFace;
      break;
    case MapStep::kDirection:
      if (key == 'E' || key == 'W') cw_pick_ = !cw_pick_;
      if (key == 'S') step_ = MapStep::kRedCorner;
      if (key == 'N') {
        const std::size_t s = gaitian::index_of(*tree_.found(), kMaxChain);
        // A face can hold one tile: free it from any slot it was on before.
        for (auto& f : saved_.face)
          if (f == face_pick_) f = 255;
        saved_.face[s] = static_cast<std::uint8_t>(face_pick_);
        saved_.orientation[s] =
            gaitian::orientation_from(gaitian::dome2v::kFaceTable[face_pick_], red_pick_, cw_pick_);
        save_map();
        rebuild_tile_map();
        ESP_LOGI(TAG, "Mapped CH%u position %u to face %d, orientation %u", tree_.found()->port,
                 tree_.found()->position, face_pick_, saved_.orientation[s]);
        face_pick_ = (face_pick_ + 1) % faces;
        red_pick_ = 0;
        tree_ = gaitian::start_tree(kMaxChain, mapped_slots());
        step_ = MapStep::kFind;
      }
      break;
  }
}

std::string GaitianDome::map_line(int line) const {
  char buf[40];
  const auto slot = tree_.found();
  switch (step_) {
    case MapStep::kFind: {
      const int left = gaitian::questions_needed(tree_.candidates.size());
      const char* lines[] = {"Find: look at one tile", "N = it is lit", "S = it is dark", "W = start over"};
      if (line == 4) {
        snprintf(buf, sizeof buf, "%d more, %d mapped", left, mapped_tiles());
        return buf;
      }
      return line >= 0 && line < 4 ? lines[line] : "";
    }
    case MapStep::kFace:
      if (line == 0) { snprintf(buf, sizeof buf, "Tile CH%u pos %u", slot->port, slot->position); return buf; }
      if (line == 1) { snprintf(buf, sizeof buf, "Face number: %d", face_pick_); return buf; }
      return line == 2 ? "E/W change, N next" : line == 3 ? "S back" : "";
    case MapStep::kRedCorner: {
      const char* where[] = {"top corner", "next clockwise", "next counter-cw"};
      if (line == 0) return "Red LED corner is at:";
      if (line == 1) return where[red_pick_];
      return line == 2 ? "(as seen from below)" : line == 3 ? "E/W change, N next" : "";
    }
    case MapStep::kDirection:
      if (line == 0) return "Red > green > blue";
      if (line == 1) return cw_pick_ ? "goes clockwise" : "goes counter-clockwise";
      return line == 2 ? "(as seen from below)" : line == 3 ? "E/W change, N save" : "";
  }
  return "";
}

void GaitianDome::dump_config() {
  ESP_LOGCONFIG(TAG, "盖天说 dome");
  ESP_LOGCONFIG(TAG, "  Pins: SR_DATA %u, SR_CLK %u, SR_LATCH %u, DCLK %u, LE %u", pins_[0], pins_[1], pins_[2],
                pins_[3], pins_[4]);
  ESP_LOGCONFIG(TAG, "  Latitude: %.2f, budget %.0f mA, frame every %u ms", sun_.latitude_deg,
                settings_.budget_milliamps, interval_ms_);
  for (std::size_t p = 0; p < gaitian::kPorts; ++p) {
    if (!map_[p].empty()) {
      ESP_LOGCONFIG(TAG, "  CH%u: %u tiles", static_cast<unsigned>(p), static_cast<unsigned>(map_[p].size()));
    }
  }
}

}  // namespace gaitian_dome
}  // namespace esphome
