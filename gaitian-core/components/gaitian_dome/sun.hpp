// The saguaro's sun: the same model as Home Assistant's packages/saguaro.yaml,
// so the dome and the terrarium lamp always agree.
//
// - Latitude 29.1 N (Hermosillo), real day of the year.
// - "Model noon" is not the real solar noon: it is the study's daily heat peak
//   (sensor.study_daily_heat_peak, minutes after midnight UTC) minus a shift
//   (0 by default).
// - Declination: 23.44 deg x sin(2 pi (284 + day) / 365).
//
// Azimuth is not in the Home Assistant model; it comes from the same hour
// angle and declination. Degrees, azimuth clockwise from north.
#pragma once

#include <cstdint>

namespace gaitian {

struct SunSettings {
  double latitude_deg = 29.1;
  int noon_minute_utc = 12 * 60;  // sensor.study_daily_heat_peak
  double shift_hours = 0;         // model noon = heat peak - shift
};

struct SunPosition {
  double elevation_deg;
  double azimuth_deg;
  double solar_hour;  // hours from model noon, -12 .. +12
};

// Hours from model noon for a UTC time of day, wrapped to (-12, 12].
double solar_hour(const SunSettings& s, double minute_of_day_utc);

// Sun position for a day of the year (1..366) and an hour from model noon.
SunPosition sun_at(double latitude_deg, int day_of_year, double solar_hour);

// Sun position for a UTC time: day of year and minute of the day.
SunPosition sun_now(const SunSettings& s, int day_of_year, double minute_of_day_utc);

// Noon elevation at the summer solstice for this latitude: the 100 % point of
// the brightness scale (84.34 deg at 29.1 N with this declination model).
double solstice_noon_elevation(double latitude_deg);

}  // namespace gaitian
