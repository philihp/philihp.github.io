#include "sky.hpp"

#include <algorithm>
#include <cmath>

namespace gaitian {

namespace {
constexpr double kRad = 3.14159265358979323846 / 180;

double smoothstep(double a, double b, double x) {
  const double t = std::clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3 - 2 * t);
}
double lerp(double a, double b, double t) { return a + (b - a) * t; }
Xy lerp(Xy a, Xy b, double t) { return {lerp(a.x, b.x, t), lerp(a.y, b.y, t)}; }

// Colour temperature of daylight for a sun elevation.
double daylight_kelvin(double el) {
  if (el >= 35) return 5000;
  if (el >= 15) return lerp(4300, 5000, (el - 15) / 20);
  if (el >= 5) return lerp(3000, 4300, (el - 5) / 10);
  return lerp(2000, 3000, std::clamp(el / 5, 0.0, 1.0));
}

constexpr Xy kBlueSky{0.235, 0.250};
constexpr Xy kDeepRed{0.620, 0.335};
constexpr Xy kVenusPink{0.400, 0.330};
constexpr Xy kGreenFlash{0.280, 0.600};
}  // namespace

double angle_between(dome2v::Direction a, dome2v::Direction b) {
  const auto v = [](dome2v::Direction d) {
    const double az = d.azimuth_deg * kRad, el = d.elevation_deg * kRad;
    return std::array<double, 3>{std::cos(el) * std::sin(az), std::cos(el) * std::cos(az), std::sin(el)};
  };
  const auto p = v(a), q = v(b);
  return std::acos(std::clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1.0, 1.0)) / kRad;
}

TileLight sky_tile(const SunPosition& sun, dome2v::Direction tile, bool sun_face, const SkySettings& s,
                   double latitude_deg) {
  const double el = sun.elevation_deg;
  const double gamma = angle_between({sun.azimuth_deg, std::max(el, 0.0)}, tile);
  const double horizon = std::exp(-tile.elevation_deg / 25);  // 1 at the rim, ~0.03 at the top

  // Green flash: the sun disc face, while the setting sun's upper edge crosses the horizon.
  const double edge = -0.27;  // sun's angular radius
  if (s.green_flash && sun_face && sun.solar_hour > 0 && el <= edge && el > edge - s.green_flash_band_deg)
    return {kGreenFlash, 0.15};

  // One brightness curve across sunset, so nothing jumps when the sun crosses
  // the horizon: daylight above, a glow that fades to dark by the end of
  // twilight below.
  const double full_el = s.full_power_elevation_deg > 0 ? s.full_power_elevation_deg : solstice_noon_elevation(latitude_deg);
  const double full = std::sin(full_el * kRad);
  const double day = el > 0 ? std::pow(std::clamp(std::sin(el * kRad) / full, 0.0, 1.0), s.sunset_lift) : 0;
  const double twilight = std::pow(std::clamp(1 - el / s.twilight_end_deg, 0.0, 1.0), 2);
  const double amp = el > 0 ? std::max(day, s.sunset_glow * (1 - smoothstep(0, 10, el))) : s.sunset_glow * twilight;
  if (amp <= 0) return {planck_xy(5000), 0};  // night

  const double low = 1 - smoothstep(4, 25, el);
  const double glow = std::exp(-gamma / (25 + 45 * (1 - low)));
  const double toward_sun = glow * (0.35 + 0.65 * horizon);
  // At full power (day = 1) every tile is at 1, whatever the gamma. Below that, tiles
  // away from the sun dim a little (to 0.92) as the sky gradient starts.
  const double daytime = 1 - 0.08 * (1 - glow) * (1 - day);
  double level = amp * ((1 - low) * daytime + low * (0.04 * (1 - low) + toward_sun));
  if (sun_face && el > 0) level = std::max(level, day);

  Xy xy;
  if (el > 0) {
    const double kelvin = std::max(1700.0, daylight_kelvin(el) - low * glow * 900);
    xy = lerp(planck_xy(kelvin), kBlueSky, low * (1 - glow) * 0.65);
  } else {
    const double t = el / s.twilight_end_deg;  // 0 at sunset, 1 at the end of twilight
    xy = lerp(planck_xy(2000), kDeepRed, t);
    const double venus = smoothstep(110, 160, gamma) * horizon * (1 - t) * 0.012;
    if (venus > level) {
      xy = kVenusPink;
      level = venus;
    }
  }
  return {xy, level < s.off_below ? 0 : std::min(level, 1.0)};
}

}  // namespace gaitian
