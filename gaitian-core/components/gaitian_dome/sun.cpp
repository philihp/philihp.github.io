#include "sun.hpp"

#include <algorithm>
#include <cmath>

namespace gaitian {

namespace {
constexpr double kPi = 3.14159265358979323846;
constexpr double kRad = kPi / 180;

double declination_deg(int day_of_year) { return 23.44 * std::sin(2 * kPi * (284 + day_of_year) / 365.0); }
}  // namespace

double solar_hour(const SunSettings& s, double minute_of_day_utc) {
  const double noon = std::fmod(s.noon_minute_utc - s.shift_hours * 60 + 1440, 1440);
  const double h = std::fmod((minute_of_day_utc - noon) / 60 + 48, 24);
  return h > 12 ? h - 24 : h;
}

SunPosition sun_at(double latitude_deg, int day_of_year, double hour) {
  const double lat = latitude_deg * kRad;
  const double dec = declination_deg(day_of_year) * kRad;
  const double ha = hour * 15 * kRad;
  const double s = std::sin(lat) * std::sin(dec) + std::cos(lat) * std::cos(dec) * std::cos(ha);
  const double el = std::asin(std::clamp(s, -1.0, 1.0));
  const double a = std::atan2(std::sin(ha), std::cos(ha) * std::sin(lat) - std::tan(dec) * std::cos(lat));
  return {el / kRad, std::fmod(a / kRad + 540, 360), hour};
}

SunPosition sun_now(const SunSettings& s, int day_of_year, double minute_of_day_utc) {
  return sun_at(s.latitude_deg, day_of_year, solar_hour(s, minute_of_day_utc));
}

double solstice_noon_elevation(double latitude_deg) { return 90 - std::fabs(latitude_deg - 23.44); }

}  // namespace gaitian
