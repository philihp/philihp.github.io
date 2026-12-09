#pragma once
// One moment of the dome for the simulators (the command-line tools and the WebAssembly
// page). The same steps as build_frame (sky, gamma, kappa, mix, current budget), for
// any dome: the caller gives the face centres and corners.

#include <array>
#include <vector>

#include "color.hpp"
#include "dome2v.hpp"
#include "dome_frame.hpp"
#include "sun.hpp"

namespace gaitian {

struct SimFaces {
  std::vector<dome2v::Direction> centres;
  std::vector<std::array<dome2v::Direction, 3>> corners;
};

struct SimSample {
  double hour = 0;          // solar hour, 0..24 (12 = noon)
  double elevation_deg = 0;
  double azimuth_deg = 0;
  double sun = 0;           // the real sun's level, 1 = summer-solstice noon
  double milliamps = 0;     // whole dome, after the current budget
  double lumens = 0;        // whole dome
  int lit = 0;              // tiles with any light
  int sun_face = -1;
  std::array<double, kGroups> mean{};  // average PWM of each LED group over all tiles
  std::array<double, kGroups> peak{};  // brightest single LED of each group
  std::array<double, 5> disc{};        // the sun tile's five cool LEDs
  std::vector<std::array<double, 3>> rgb;          // each face's light, linear sRGB, 1 = full
  std::vector<std::array<double, kGroups>> levels;  // each face's PWM per group
};

// The dome at `minutes` after midnight (solar time) on `day_of_year`.
SimSample simulate(const SimFaces& faces, const DomeSettings& s, double latitude_deg, int day_of_year,
                   double minutes);

}  // namespace gaitian
