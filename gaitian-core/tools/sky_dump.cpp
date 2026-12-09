// Print the dome's light for a list of moments as JSON, for tools/sky_preview.py.
// usage: sky_dump <day_of_year> <hour from model noon>...
#include <cstdio>
#include <cstdlib>

#include "../components/gaitian_dome/dome_frame.hpp"

using namespace gaitian;

int main(int argc, char** argv) {
  const int day = std::atoi(argv[1]);
  const double lat = 29.1;
  const DomeSettings settings;
  const TileMap map = default_tile_map();
  std::printf("[");
  for (int a = 2; a < argc; ++a) {
    const double hour = std::atof(argv[a]);
    const SunPosition sun = sun_at(lat, day, hour);
    const int sf = sun_face(sun);
    std::printf("%s{\"hour\":%.3f,\"el\":%.2f,\"az\":%.2f,\"faces\":[", a > 2 ? "," : "", hour, sun.elevation_deg,
                sun.azimuth_deg);
    const double full = full_white_lumens(settings.white_tolerance_duv) * settings.brightness;
    for (std::size_t f = 0; f < dome2v::kFaces; ++f) {
      const auto light = sky_tile(sun, dome2v::kFaceTable[f].centre, static_cast<int>(f) == sf, settings.sky, lat);
      const Mix m = mix(light.xy, light.level * full);
      const auto rgb = to_linear_srgb(light_of(m.levels));
      std::printf("%s[%.5f,%.5f,%.5f]", f ? "," : "", rgb[0] / full, rgb[1] / full, rgb[2] / full);
    }
    std::printf("]}");
  }
  std::printf("]\n");
}
