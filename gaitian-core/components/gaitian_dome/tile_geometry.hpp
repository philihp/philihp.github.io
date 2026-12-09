// Where the five cool white LEDs sit on a Rev D tile, and which way each one
// looks once the tile is on a dome face. Used to shape the sun disc inside the
// tile that holds the sun: the cool LEDs nearest the sun get more of the light.
#pragma once

#include <array>
#include <cstdint>

#include "dome2v.hpp"

namespace gaitian {

// Tile corners (sharp, before rounding) in the tile's own KiCad frame, mm:
// apex A up, then B and C. Centroid (100, 100), circumradius 19.63 mm.
// Cool LEDs (from tileD.kicad_pcb), in the order of their MBI5043 outputs
// OUT0, OUT2, OUT5, OUT7, OUT13 = D10, D12, D2, D4, D7, as barycentric weights
// of (A, B, C).
struct CoolLed {
  std::uint8_t output;
  std::array<double, 3> bary;
};

std::array<CoolLed, 5> cool_leds();

// Orientation of a tile on its face: 0..2 = which face vertex the tile's apex
// sits on; +3 = mounted mirrored. Set per tile at install with identify mode.
using Orientation = std::uint8_t;

// Direction each cool LED looks, for a tile on a face with these vertices.
std::array<dome2v::Direction, 5> cool_led_directions(const std::array<dome2v::Direction, 3>& face, Orientation o);

// Spread a cool group level over the five LEDs so the ones nearest the sun get
// more, keeping the total light of the group (each LED still within 0..1).
// `focus` 0 gives an even spread; 1 the full sun-disc shape.
std::array<double, 5> cool_spread(double group_level, const std::array<dome2v::Direction, 5>& dirs,
                                  dome2v::Direction sun, double focus);

}  // namespace gaitian
