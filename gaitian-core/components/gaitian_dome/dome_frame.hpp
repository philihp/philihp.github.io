// Build a tile frame for the whole dome: sun -> sky per face -> LED mix -> 16-bit PWM.
#pragma once

#include <array>
#include <cstdint>
#include <vector>

#include "mixer.hpp"
#include "sky.hpp"
#include "tile_geometry.hpp"
#include "tile_protocol.hpp"

namespace gaitian {

// Which face each tile is on: map[port][i] = face of the i-th tile from the port.
using TileMap = std::array<std::vector<std::uint8_t>, kPorts>;

TileMap default_tile_map();

struct DomeSettings {
  SkySettings sky;
  double brightness = 1.0;           // master, 0..1
  double budget_milliamps = 20000;   // the whole dome; levels scale down to stay under it
  // Kappa (κ), the sun focus, 0..1: how tightly the dome's light gathers around the
  // sun, named after the concentration parameter of the von Mises-Fisher distribution.
  // It moves light from tiles far from the sun to the tiles nearest it, which
  // fill to 100 % first. The dome's total light (the cactus's light) stays the same; the
  // edge of the lit area gets sharper and shadows get stronger. 1 = every tile is either
  // full, dark, or the one tile at the edge; 0 = the plain sky gradient. Only while the
  // sun is up (twilight keeps its gradient).
  double kappa = 1.0;
  // Perceptual gamma: the sky model's levels are taken as how bright a tile should look,
  // and light = level ^ gamma. Applied to each tile's total brightness, never to single
  // LED colours, so the colour mix stays correct. 1 = levels are light. 2.5 = the old
  // blinky-dome output curve.
  double perceptual_gamma = 2.5;
  // Let each tile's colour move by up to this much (CIE 1960 duv) toward where it makes
  // more light. 0.004 gives about +9 % at 5000 K; a tint starts to show near 0.003-0.004.
  double white_tolerance_duv = 0.004;
  std::array<Orientation, dome2v::kFaces> orientation{};  // per face, set at install
};

struct DomeFrame {
  Frame frame;
  double milliamps = 0;  // estimated current, after the budget
  int lit_tiles = 0;
  int sun_face = -1;
};

// The face nearest the sun (by face centre), or -1 when the sun is below the horizon.
int sun_face(const SunPosition& sun);

// PWM values for one tile from group levels. Each group's outputs get its
// level, except the cool LEDs, which take `cool` (one level each, in the
// order of cool_leds()) when it is given.
TileValues tile_values(const Levels& levels, const std::array<double, 5>* cool = nullptr);

// One tile's light before focus: how much it asks for, the most it can make at its colour,
// and its angle to the sun.
struct TileRequest {
  double lumens;
  double max_lumens;
  double sun_angle_deg;
};

// The lumens each tile gets after focus. Fills tiles to their maximum in order of angle
// to the sun with the total that was asked for, then blends that with the request by
// `focus`. The sum stays the same and no tile goes over its maximum.
std::vector<double> focus_toward_sun(const std::vector<TileRequest>& tiles, double focus);

// Every tile's colour and lumens for one moment: sky model, perceptual gamma, then sun
// focus. build_frame and the simulator tools both use this, so they agree.
struct TileLights {
  std::vector<Xy> colour;
  std::vector<double> lumens;
};
TileLights light_tiles(const SunPosition& sun, const std::vector<dome2v::Direction>& centres, int sun_index,
                       const DomeSettings& s, double latitude_deg, double full_lumens);

DomeFrame build_frame(const SunPosition& sun, const TileMap& map, const DomeSettings& s, double latitude_deg);

}  // namespace gaitian
