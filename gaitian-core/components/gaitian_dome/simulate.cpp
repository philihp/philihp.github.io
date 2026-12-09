#include "simulate.hpp"

#include <algorithm>
#include <cmath>

#include "mixer.hpp"
#include "sky.hpp"
#include "tile_geometry.hpp"

namespace gaitian {

SimSample simulate(const SimFaces& faces, const DomeSettings& s, double latitude_deg, int day_of_year,
                   double minutes) {
  constexpr double kRad = 3.14159265358979323846 / 180;
  const auto& centres = faces.centres;
  const std::size_t n = centres.size();
  const double full = full_white_lumens(s.white_tolerance_duv) * s.brightness;
  const SunPosition sun = sun_at(latitude_deg, day_of_year, minutes / 60 - 12);
  const dome2v::Direction sd{sun.azimuth_deg, std::max(sun.elevation_deg, 0.0)};

  SimSample out;
  out.hour = minutes / 60;
  out.elevation_deg = sun.elevation_deg;
  out.azimuth_deg = sun.azimuth_deg;
  out.sun = std::clamp(std::sin(sun.elevation_deg * kRad) / std::sin(solstice_noon_elevation(latitude_deg) * kRad), 0.0, 1.0);
  if (sun.elevation_deg >= -1 && n > 0)
    out.sun_face = static_cast<int>(std::min_element(centres.begin(), centres.end(), [&](auto a, auto b) {
                                      return angle_between(sd, a) < angle_between(sd, b);
                                    }) - centres.begin());

  const auto lit = light_tiles(sun, centres, out.sun_face, s, latitude_deg, full);
  std::vector<Mix> mixes;
  mixes.reserve(n);
  double ma = 0;
  for (std::size_t f = 0; f < n; ++f) {
    mixes.push_back(lit.lumens[f] > 0 ? mix(lit.colour[f], lit.lumens[f]) : Mix{});
    ma += mixes.back().milliamps;
  }
  const double budget = ma > s.budget_milliamps ? s.budget_milliamps / ma : 1.0;
  out.milliamps = ma * budget;
  out.rgb.resize(n);
  out.levels.resize(n);
  for (std::size_t f = 0; f < n; ++f) {
    Levels l = mixes[f].levels;
    for (auto& x : l) x *= budget;
    const auto rgb = to_linear_srgb(light_of(l));
    for (int c = 0; c < 3; ++c) out.rgb[f][c] = full > 0 ? rgb[c] / full : 0;
    for (int g = 0; g < kGroups; ++g) {
      out.levels[f][g] = std::clamp(l[g], 0.0, 1.0);
      out.mean[g] += l[g] / static_cast<double>(n);
      out.peak[g] = std::max(out.peak[g], l[g]);
    }
    out.lumens += mixes[f].lumens * budget;
    out.lit += mixes[f].lumens > 0;
    if (static_cast<int>(f) == out.sun_face && f < faces.corners.size()) {
      // Sun disc: the five cool LEDs of the sun's tile, each on its own.
      out.disc = cool_spread(l[kCool], cool_led_directions(faces.corners[f], 0), sd, 1.0);
      for (double x : out.disc) out.peak[kCool] = std::max(out.peak[kCool], x);
    }
  }
  return out;
}

}  // namespace gaitian
