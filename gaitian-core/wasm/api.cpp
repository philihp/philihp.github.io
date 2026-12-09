// WebAssembly entry points for the day simulator page. The page gives the dome's faces
// and settings, then asks for one moment at a time; this runs the firmware's own core.
// Everything the page reads comes back in one Float64 block (see gt_sample).

#include <array>
#include <cstddef>

#include "../components/gaitian_dome/simulate.hpp"
#include "runtime.hpp"

using namespace gaitian;

namespace {
constexpr std::size_t kMaxFaces = 512;
double g_in[kMaxFaces * 8];
double g_out[24 + 5 + kMaxFaces * (3 + kGroups)];
int g_faces = 0;
DomeSettings g_settings;
double g_latitude = 29.1;
}  // namespace

extern "C" {

// Where the page writes the faces: 8 doubles each (centre az el, then three corners az el).
__attribute__((export_name("gt_input"))) double* gt_input() { return g_in; }
__attribute__((export_name("gt_max_faces"))) int gt_max_faces() { return static_cast<int>(kMaxFaces); }
__attribute__((export_name("gt_set_faces"))) void gt_set_faces(int n) {
  g_faces = n < 0 ? 0 : (n > static_cast<int>(kMaxFaces) ? static_cast<int>(kMaxFaces) : n);
}

__attribute__((export_name("gt_set_settings")))
void gt_set_settings(double kappa, double gamma, double tolerance_duv, double full_power_elevation_deg,
                     double budget_milliamps, double latitude_deg) {
  g_settings.kappa = kappa;
  g_settings.perceptual_gamma = gamma;
  g_settings.white_tolerance_duv = tolerance_duv;
  g_settings.sky.full_power_elevation_deg = full_power_elevation_deg;
  g_settings.budget_milliamps = budget_milliamps;
  g_latitude = latitude_deg;
}

__attribute__((export_name("gt_groups"))) int gt_groups() { return kGroups; }

__attribute__((export_name("gt_full_lumens"))) double gt_full_lumens() {
  wasm_rt::reset_heap();
  return full_white_lumens(g_settings.white_tolerance_duv) * g_settings.brightness;
}

// One moment. Returns g_out:
//   [0] hour, [1] elevation, [2] azimuth, [3] sun, [4] mA, [5] lumens, [6] lit, [7] sun face,
//   [8..8+G) mean, [8+G..8+2G) peak, then 5 disc values, then per face 3 rgb, then per face G levels.
__attribute__((export_name("gt_sample"))) double* gt_sample(int day_of_year, double minutes) {
  wasm_rt::reset_heap();
  SimFaces faces;
  faces.centres.reserve(g_faces);
  faces.corners.reserve(g_faces);
  for (int f = 0; f < g_faces; ++f) {
    const double* d = g_in + f * 8;
    faces.centres.push_back({d[0], d[1]});
    faces.corners.push_back({{{d[2], d[3]}, {d[4], d[5]}, {d[6], d[7]}}});
  }
  const SimSample x = simulate(faces, g_settings, g_latitude, day_of_year, minutes);
  double* o = g_out;
  *o++ = x.hour; *o++ = x.elevation_deg; *o++ = x.azimuth_deg; *o++ = x.sun;
  *o++ = x.milliamps; *o++ = x.lumens; *o++ = x.lit; *o++ = x.sun_face;
  for (double v : x.mean) *o++ = v;
  for (double v : x.peak) *o++ = v;
  for (double v : x.disc) *o++ = v;
  for (const auto& c : x.rgb) for (double v : c) *o++ = v;
  for (const auto& l : x.levels) for (double v : l) *o++ = v;
  return g_out;
}

}  // extern "C"
