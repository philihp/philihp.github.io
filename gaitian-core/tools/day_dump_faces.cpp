// Like day_dump, for any dome: face centres come on stdin as "azimuth elevation" lines.
// Every tile is the same Rev D tile, so the light, the current and the per-tile PWM use the
// firmware's own sky model and mixer; only the face directions change.
// Each stdin line: centre az el, then the three vertices az el.
// usage: day_dump_faces <day_of_year> <minutes per step> < faces.txt
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

#include "../components/gaitian_dome/dome_frame.hpp"
#include "../components/gaitian_dome/simulate.hpp"

using namespace gaitian;

int main(int argc, char** argv) {
  const int day = std::atoi(argv[1]);
  const double step = std::atof(argv[2]);
  const double lat = 29.1;
  std::vector<dome2v::Direction> faces;
  std::vector<std::array<dome2v::Direction, 3>> verts;
  for (double c[8]; std::scanf("%lf %lf %lf %lf %lf %lf %lf %lf", c, c + 1, c + 2, c + 3, c + 4, c + 5, c + 6, c + 7) == 8;) {
    faces.push_back({c[0], c[1]});
    verts.push_back({{{c[2], c[3]}, {c[4], c[5]}, {c[6], c[7]}}});
  }
  DomeSettings settings;
  if (argc > 3) settings.kappa = std::atof(argv[3]);
  if (argc > 4) settings.perceptual_gamma = std::atof(argv[4]);
  const double full = full_white_lumens(settings.white_tolerance_duv) * settings.brightness;
  const SimFaces sim{faces, verts};
  std::printf("{\"day\":%d,\"step\":%g,\"tiles\":%zu,\"full_lm\":%.3f,\"groups\":[", day, step, faces.size(), full);
  for (int g = 0; g < kGroups; ++g) std::printf("%s\"%s\"", g ? "," : "", kGroupTable[g].name);
  std::printf("],\"samples\":[");
  for (double m = 0; m < 1440; m += step) {
    const auto x = simulate(sim, settings, lat, day, m);
    std::printf("%s{\"h\":%.3f,\"el\":%.2f,\"az\":%.1f,\"sun\":%.4f,\"faces\":[", m > 0 ? "," : "", x.hour,
                x.elevation_deg, x.azimuth_deg, x.sun);
    for (std::size_t f = 0; f < faces.size(); ++f)
      std::printf("%s[%.4f,%.4f,%.4f]", f ? "," : "", x.rgb[f][0], x.rgb[f][1], x.rgb[f][2]);
    // PWM duty of every group on every face, one byte each (0..255 = 0..100 %), as hex.
    std::printf("],\"p\":\"");
    for (std::size_t f = 0; f < faces.size(); ++f)
      for (int g = 0; g < kGroups; ++g) std::printf("%02x", static_cast<unsigned>(std::lround(x.levels[f][g] * 255)));
    std::printf("\",\"mA\":%.0f,\"lit\":%d,\"lm\":%.1f,\"mean\":[", x.milliamps, x.lit, x.lumens);
    for (int g = 0; g < kGroups; ++g) std::printf("%s%.4f", g ? "," : "", x.mean[g]);
    std::printf("],\"peak\":[");
    for (int g = 0; g < kGroups; ++g) std::printf("%s%.4f", g ? "," : "", x.peak[g]);
    std::printf("],\"disc\":[");
    for (int k = 0; k < 5; ++k) std::printf("%s%.4f", k ? "," : "", x.disc[k]);
    std::printf("]}");
  }
  std::printf("]}\n");
}
