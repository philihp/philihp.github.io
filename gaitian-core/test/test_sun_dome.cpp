// Host tests: the saguaro sun model against Home Assistant's numbers, and the 2V dome table.
#include <cmath>
#include <set>

#include "../components/gaitian_dome/dome2v.hpp"
#include "../components/gaitian_dome/sun.hpp"
#include "check.hpp"

using namespace gaitian;

namespace {
bool near(double a, double b, double tol) { return std::fabs(a - b) <= tol; }
bool same_point(const dome2v::Direction& a, const dome2v::Direction& b) {
  const bool top = a.elevation_deg > 89.99 && b.elevation_deg > 89.99;
  return top || (near(a.azimuth_deg, b.azimuth_deg, 1e-3) && near(a.elevation_deg, b.elevation_deg, 1e-3));
}
int shared_vertices(const dome2v::Face& a, const dome2v::Face& b) {
  int n = 0;
  for (const auto& p : a.vertices)
    for (const auto& q : b.vertices) n += same_point(p, q);
  return n;
}
}  // namespace

TEST(sun_matches_home_assistant) {
  // sensor.saguaro_sun_elevation read -27.13 at solar hour 7.3 on 2026-12-05 (day 339).
  CHECK(near(sun_at(29.1, 339, 7.3).elevation_deg, -27.13, 0.01));
  // Values from the same template formula.
  CHECK(near(sun_at(29.1, 339, 0).elevation_deg, 38.32, 0.01));
  CHECK(near(sun_at(29.1, 339, -3).elevation_deg, 22.56, 0.01));
  CHECK(near(sun_at(29.1, 339, 4.5).elevation_deg, 7.01, 0.01));
}

TEST(sun_azimuth) {
  CHECK(near(sun_at(29.1, 339, 0).azimuth_deg, 180, 1e-6));  // model noon: due south
  CHECK(near(sun_at(29.1, 339, -3).azimuth_deg, 135.01, 0.01));
  CHECK(near(sun_at(29.1, 339, 4.5).azimuth_deg, 239.26, 0.01));
  CHECK(sun_at(29.1, 172, -5).azimuth_deg < 180);  // morning sun is east of south
}

TEST(solar_hour_wraps) {
  SunSettings s;
  s.noon_minute_utc = 21 * 60;  // a heat peak at 21:00 UTC
  CHECK(near(solar_hour(s, 21 * 60), 0, 1e-9));
  CHECK(near(solar_hour(s, 3 * 60), 6, 1e-9));     // 03:00 next day
  CHECK(near(solar_hour(s, 10 * 60), -11, 1e-9));
  s.shift_hours = 2;
  CHECK(near(solar_hour(s, 21 * 60), 2, 1e-9));
}

TEST(solstice_scale) { CHECK(near(solstice_noon_elevation(29.1), 84.34, 0.01)); }

TEST(dome_faces) {
  using namespace dome2v;
  CHECK(kFaceTable.size() == 40);
  for (const auto& f : kFaceTable) {
    CHECK(f.centre.elevation_deg > 0);
    for (const auto& v : f.vertices) CHECK(v.elevation_deg > -1e-6);
  }
}

TEST(default_map_covers_the_dome) {
  using namespace dome2v;
  std::set<int> seen;
  for (const auto& chain : kDefaultMap) {
    // Starts on the rim: two vertices on the horizon.
    int low = 0;
    for (const auto& v : kFaceTable[chain[0]].vertices) low += v.elevation_deg < 1e-6;
    CHECK(low == 2);
    for (std::size_t i = 0; i < chain.size(); ++i) {
      seen.insert(chain[i]);
      if (i > 0) CHECK(shared_vertices(kFaceTable[chain[i - 1]], kFaceTable[chain[i]]) == 2);
    }
  }
  CHECK(seen.size() == kFaces);
}

int main() { return gaitian::test::run_all(); }
