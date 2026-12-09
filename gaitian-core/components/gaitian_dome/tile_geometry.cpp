#include "tile_geometry.hpp"

#include <algorithm>
#include <cmath>
#include <numeric>

#include "sky.hpp"

namespace gaitian {

namespace {
constexpr double kRad = 3.14159265358979323846 / 180;
constexpr double kR = 19.63;  // tile circumradius, mm
constexpr double kAx = 100, kAy = 100 - kR;
constexpr double kBx = 100 + kR * 0.8660254037844386, kBy = 100 + kR / 2;
constexpr double kCx = 100 - kR * 0.8660254037844386, kCy = 100 + kR / 2;

std::array<double, 3> bary(double x, double y) {
  const double d = (kBy - kCy) * (kAx - kCx) + (kCx - kBx) * (kAy - kCy);
  const double a = ((kBy - kCy) * (x - kCx) + (kCx - kBx) * (y - kCy)) / d;
  const double b = ((kCy - kAy) * (x - kCx) + (kAx - kCx) * (y - kCy)) / d;
  return {a, b, 1 - a - b};
}

std::array<double, 3> vec(dome2v::Direction d) {
  const double az = d.azimuth_deg * kRad, el = d.elevation_deg * kRad;
  return {std::cos(el) * std::sin(az), std::cos(el) * std::cos(az), std::sin(el)};
}

dome2v::Direction dir(const std::array<double, 3>& v) {
  const double n = std::sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  const double el = std::asin(std::clamp(v[2] / n, -1.0, 1.0)) / kRad;
  return {std::fmod(std::atan2(v[0], v[1]) / kRad + 360, 360), el};
}
}  // namespace

std::array<CoolLed, 5> cool_leds() {
  return {{{0, bary(91.598, 99.999)},    // D10
           {2, bary(95.798, 92.724)},    // D12
           {5, bary(104.202, 92.724)},   // D2
           {7, bary(108.402, 99.999)},   // D4
           {13, bary(100.000, 107.277)}}};  // D7
}

std::array<dome2v::Direction, 5> cool_led_directions(const std::array<dome2v::Direction, 3>& face, Orientation o) {
  const int r = o % 3;
  const bool mirror = o >= 3;
  const auto va = vec(face[r]), vb = vec(face[(r + (mirror ? 2 : 1)) % 3]), vc = vec(face[(r + (mirror ? 1 : 2)) % 3]);
  const auto leds = cool_leds();
  std::array<dome2v::Direction, 5> out{};
  for (std::size_t k = 0; k < leds.size(); ++k) {
    const auto& w = leds[k].bary;
    out[k] = dir({w[0] * va[0] + w[1] * vb[0] + w[2] * vc[0], w[0] * va[1] + w[1] * vb[1] + w[2] * vc[1],
                  w[0] * va[2] + w[1] * vb[2] + w[2] * vc[2]});
  }
  return out;
}

std::array<double, 5> cool_spread(double level, const std::array<dome2v::Direction, 5>& dirs, dome2v::Direction sun,
                                  double focus) {
  std::array<double, 5> out{};
  if (level <= 0) return out;
  if (level >= 1) return {1, 1, 1, 1, 1};
  // Shape: the LED nearest the sun gets the most. Width of a few degrees,
  // about the spacing of the LEDs on a 2V face.
  std::array<double, 5> shape{};
  for (std::size_t k = 0; k < 5; ++k) shape[k] = (1 - focus) + focus * std::exp(-angle_between(dirs[k], sun) / 6.0);
  // Water-fill: levels = min(1, c * shape), with c chosen so the total is 5 * level.
  const auto total = [&](double c) {
    return std::accumulate(shape.begin(), shape.end(), 0.0, [&](double s, double w) { return s + std::min(1.0, c * w); });
  };
  double lo = 0, hi = 1;
  while (total(hi) < 5 * level) hi *= 2;
  for (int i = 0; i < 50; ++i) {
    const double mid = (lo + hi) / 2;
    (total(mid) < 5 * level ? lo : hi) = mid;
  }
  for (std::size_t k = 0; k < 5; ++k) out[k] = std::min(1.0, hi * shape[k]);
  return out;
}

}  // namespace gaitian
