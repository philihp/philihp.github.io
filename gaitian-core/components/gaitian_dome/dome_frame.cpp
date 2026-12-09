#include "dome_frame.hpp"

#include <algorithm>
#include <cmath>

namespace gaitian {

TileMap default_tile_map() {
  TileMap map;
  for (std::size_t c = 0; c < dome2v::kDefaultChains; ++c)
    map[c].assign(dome2v::kDefaultMap[c].begin(), dome2v::kDefaultMap[c].end());
  return map;
}

int sun_face(const SunPosition& sun) {
  if (sun.elevation_deg < -1) return -1;
  const dome2v::Direction d{sun.azimuth_deg, std::max(sun.elevation_deg, 0.0)};
  const auto& t = dome2v::kFaceTable;
  const auto best = std::min_element(t.begin(), t.end(), [&](const auto& a, const auto& b) {
    return angle_between(d, a.centre) < angle_between(d, b.centre);
  });
  return static_cast<int>(best - t.begin());
}

TileValues tile_values(const Levels& levels, const std::array<double, 5>* cool) {
  const auto pwm = [](double level, double cap) {
    return static_cast<std::uint16_t>(std::lround(std::clamp(level, 0.0, cap) * 65535));
  };
  TileValues v{};
  for (int g = 0; g < kGroups; ++g)
    for (auto out : kGroupTable[g].outputs)
      if (out >= 0) v[out] = pwm(levels[g], kGroupTable[g].cap);
  if (cool != nullptr) {
    const auto leds = cool_leds();
    for (std::size_t k = 0; k < leds.size(); ++k) v[leds[k].output] = pwm((*cool)[k], kGroupTable[kCool].cap);
  }
  return v;
}

std::vector<double> focus_toward_sun(const std::vector<TileRequest>& tiles, double focus) {
  const double f = std::clamp(focus, 0.0, 1.0);
  std::vector<std::size_t> order(tiles.size());
  for (std::size_t i = 0; i < order.size(); ++i) order[i] = i;
  std::stable_sort(order.begin(), order.end(),
                   [&](std::size_t a, std::size_t b) { return tiles[a].sun_angle_deg < tiles[b].sun_angle_deg; });
  double left = 0;
  for (const auto& t : tiles) left += t.lumens;
  std::vector<double> filled(tiles.size(), 0.0);
  for (auto i : order) {
    filled[i] = std::min(tiles[i].max_lumens, left);
    left -= filled[i];
  }
  std::vector<double> out(tiles.size());
  for (std::size_t i = 0; i < tiles.size(); ++i) out[i] = (1 - f) * tiles[i].lumens + f * filled[i];
  return out;
}

TileLights light_tiles(const SunPosition& sun, const std::vector<dome2v::Direction>& centres, int sun_index,
                       const DomeSettings& s, double latitude_deg, double full_lumens) {
  const dome2v::Direction sun_dir{sun.azimuth_deg, std::max(sun.elevation_deg, 0.0)};
  const double gamma = std::max(s.perceptual_gamma, 0.1);
  TileLights out;
  std::vector<TileRequest> want;
  for (std::size_t i = 0; i < centres.size(); ++i) {
    const auto light = sky_tile(sun, centres[i], static_cast<int>(i) == sun_index, s.sky, latitude_deg);
    const Xy xy = light.level > 0 ? brightest_nearby(light.xy, s.white_tolerance_duv) : light.xy;
    out.colour.push_back(xy);
    want.push_back({std::pow(light.level, gamma) * full_lumens,
                    light.level > 0 ? std::min(max_lumens(xy), full_lumens) : 0.0,
                    angle_between(sun_dir, centres[i])});
  }
  // Full focus from 2 deg of sun elevation up; none below the horizon.
  const double t = std::clamp(sun.elevation_deg / 2, 0.0, 1.0);
  out.lumens = focus_toward_sun(want, s.kappa * t * t * (3 - 2 * t));
  return out;
}

DomeFrame build_frame(const SunPosition& sun, const TileMap& map, const DomeSettings& s, double latitude_deg) {
  DomeFrame out;
  out.sun_face = sun_face(sun);
  const double full = full_white_lumens(s.white_tolerance_duv) * std::clamp(s.brightness, 0.0, 1.0);

  const dome2v::Direction sun_dir{sun.azimuth_deg, std::max(sun.elevation_deg, 0.0)};

  // Light every tile, mix every tile, then apply the dome's current budget to all of them.
  std::vector<dome2v::Direction> centres;
  int sun_index = -1;
  for (std::size_t p = 0; p < kPorts; ++p)
    for (auto face : map[p]) {
      if (face == out.sun_face) sun_index = static_cast<int>(centres.size());
      centres.push_back(dome2v::kFaceTable[face].centre);
    }
  const auto lit = light_tiles(sun, centres, sun_index, s, latitude_deg, full);
  const auto& colour = lit.colour;
  const auto& lumens = lit.lumens;

  std::array<std::vector<Mix>, kPorts> mixes;
  double total = 0;
  std::size_t k = 0;
  for (std::size_t p = 0; p < kPorts; ++p)
    for (std::size_t i = 0; i < map[p].size(); ++i, ++k) {
      mixes[p].push_back(lumens[k] > 0 ? mix(colour[k], lumens[k]) : Mix{});
      total += mixes[p].back().milliamps;
    }
  const double scale = total > s.budget_milliamps ? s.budget_milliamps / total : 1.0;

  for (std::size_t p = 0; p < kPorts; ++p)
    for (std::size_t t = 0; t < mixes[p].size(); ++t) {
      const auto& m = mixes[p][t];
      Levels l = m.levels;
      for (auto& x : l) x *= scale;
      const int face = map[p][t];
      if (face == out.sun_face) {
        // The sun disc: the cool LEDs nearest the sun take more of the tile's cool light.
        const auto dirs = cool_led_directions(dome2v::kFaceTable[face].vertices, s.orientation[face]);
        const auto cool = cool_spread(l[kCool], dirs, sun_dir, 1.0);
        out.frame.tiles[p].push_back(tile_values(l, &cool));
      } else {
        out.frame.tiles[p].push_back(tile_values(l));
      }
      out.lit_tiles += m.lumens > 0;
    }
  out.milliamps = total * scale;
  return out;
}

}  // namespace gaitian
