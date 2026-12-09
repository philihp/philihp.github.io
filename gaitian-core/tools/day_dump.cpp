// Dump a whole day of the dome as JSON, for the day simulation page (tools/day_page.py).
// For each moment: the sun, the intended sun brightness (the lamp's scale), the light and
// current of the whole dome, each face's colour (linear sRGB, relative to a full tile),
// and the PWM of each LED group (mean and highest over the 40 tiles).
// usage: day_dump <day_of_year> <minutes per step>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>

#include "../components/gaitian_dome/dome_frame.hpp"

using namespace gaitian;

int main(int argc, char** argv) {
  const int day = std::atoi(argv[1]);
  const double step = std::atof(argv[2]);
  const double lat = 29.1;
  const DomeSettings settings;
  const TileMap map = default_tile_map();
  const double full = full_white_lumens(settings.white_tolerance_duv) * settings.brightness;
  const double scale = std::sin(solstice_noon_elevation(lat) * 3.14159265358979323846 / 180);
  std::printf("{\"day\":%d,\"step\":%g,\"groups\":[", day, step);
  for (int g = 0; g < kGroups; ++g) std::printf("%s\"%s\"", g ? "," : "", kGroupTable[g].name);
  std::printf("],\"samples\":[");
  for (double m = 0; m < 1440; m += step) {
    const double hour = m / 60 - 12;  // model time: 12:00 is model noon
    const SunPosition sun = sun_at(lat, day, hour);
    const int sf = sun_face(sun);
    const auto frame = build_frame(sun, map, settings, lat);
    std::array<double, kGroups> mean{}, peak{};
    double lumens = 0;
    std::printf("%s{\"h\":%.3f,\"el\":%.2f,\"az\":%.1f,\"sun\":%.4f,\"mA\":%.0f,\"lit\":%d,\"faces\":[", m > 0 ? "," : "",
                hour + 12, sun.elevation_deg, sun.azimuth_deg,
                std::clamp(std::sin(sun.elevation_deg * 3.14159265358979323846 / 180) / scale, 0.0, 1.0),
                frame.milliamps, frame.lit_tiles);
    for (std::size_t f = 0; f < dome2v::kFaces; ++f) {
      const auto light = sky_tile(sun, dome2v::kFaceTable[f].centre, static_cast<int>(f) == sf, settings.sky, lat);
      const Mix mx = mix(light.xy, light.level * full);
      const auto rgb = to_linear_srgb(light_of(mx.levels));
      lumens += mx.lumens;
      for (int g = 0; g < kGroups; ++g) {
        mean[g] += mx.levels[g] / dome2v::kFaces;
        peak[g] = std::max(peak[g], mx.levels[g]);
      }
      std::printf("%s[%.4f,%.4f,%.4f]", f ? "," : "", rgb[0] / full, rgb[1] / full, rgb[2] / full);
    }
    std::printf("],\"lm\":%.1f,\"mean\":[", lumens);
    for (int g = 0; g < kGroups; ++g) std::printf("%s%.4f", g ? "," : "", mean[g]);
    std::printf("],\"peak\":[");
    for (int g = 0; g < kGroups; ++g) std::printf("%s%.4f", g ? "," : "", peak[g]);
    std::printf("]}");
  }
  std::printf("]}\n");
}
