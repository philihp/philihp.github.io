#include <array>
// Host tests: the LED mixer and the sky across a day.
#include <cmath>

#include "../components/gaitian_dome/dome_frame.hpp"
#include "check.hpp"

using namespace gaitian;

namespace {
double xy_error(Xy a, Xy b) { return std::hypot(a.x - b.x, a.y - b.y); }

// Sunset hour from model noon for a day: cos H0 = -tan(lat) tan(dec).
double sunset_hour(double lat, int day) {
  const double r = 3.14159265358979323846 / 180;
  const double dec = 23.44 * std::sin(2 * 3.14159265358979323846 * (284 + day) / 365.0) * r;
  return std::acos(-std::tan(lat * r) * std::tan(dec)) / r / 15;
}
}  // namespace

TEST(mixer_hits_whites) {
  for (double k : {1800.0, 2200.0, 2700.0, 3500.0, 4500.0, 5000.0}) {
    const Xy want = planck_xy(k);
    const Mix m = mix(want, 8);
    CHECK(!m.desaturated);
    CHECK(xy_error(to_xy(light_of(m.levels)), want) < 1e-6);
    CHECK(std::fabs(m.lumens - 8) < 1e-6);
  }
}

TEST(mixer_respects_caps) {
  const Mix m = mix({0.17, 0.69}, 1000);  // very green, far more light than a tile has
  for (int g = 0; g < kGroups; ++g) CHECK(m.levels[g] <= kGroupTable[g].cap + 1e-9);
  CHECK(m.levels[kGreen] <= 0.7 + 1e-9);
}

TEST(mixer_desaturates_out_of_gamut) {
  const Mix m = mix({0.10, 0.85}, 5);  // greener than the green LED
  CHECK(m.desaturated);
  CHECK(m.lumens > 0);
}

TEST(midday_lights_every_tile) {
  const DomeSettings s;
  const auto f = build_frame(sun_at(29.1, 172, 0), default_tile_map(), s, 29.1);
  CHECK(f.lit_tiles == 40);
  CHECK(f.sun_face >= 0);
}

TEST(sunset_lights_part_of_the_sky) {
  DomeSettings s;
  s.kappa = 0;  // the plain gradient; focus is tested on its own
  const double h = sunset_hour(29.1, 172);
  const auto noon = build_frame(sun_at(29.1, 172, 0), default_tile_map(), s, 29.1);
  const auto low = build_frame(sun_at(29.1, 172, h - 0.25), default_tile_map(), s, 29.1);
  const auto dusk = build_frame(sun_at(29.1, 172, h + 0.2), default_tile_map(), s, 29.1);
  const auto night = build_frame(sun_at(29.1, 172, h + 2), default_tile_map(), s, 29.1);
  CHECK(low.lit_tiles < noon.lit_tiles);
  CHECK(dusk.lit_tiles < low.lit_tiles);
  CHECK(dusk.lit_tiles > 0);
  CHECK(night.lit_tiles == 0);
  CHECK(low.milliamps < noon.milliamps);
}

TEST(budget_is_kept) {
  DomeSettings s;
  s.budget_milliamps = 3000;
  const auto f = build_frame(sun_at(29.1, 172, 0), default_tile_map(), s, 29.1);
  CHECK(f.milliamps <= 3000 + 1e-6);
}

TEST(green_and_blue_capped_in_frame) {
  const auto f = build_frame(sun_at(29.1, 172, 0), default_tile_map(), DomeSettings{}, 29.1);
  for (const auto& chain : f.frame.tiles)
    for (const auto& t : chain) {
      CHECK(t[14] <= 45875);  // green, OUT14
      CHECK(t[8] <= 45875);   // blue, OUT8
      for (int unused : {9, 10, 11, 12}) CHECK(t[unused] == 0);
    }
}


TEST(boost_gives_more_light_at_the_same_colour) {
  const Xy warm = planck_xy(3000);
  const Mix cheap = mix(warm, 1);         // well inside the cheapest mix
  const Mix asked = mix(warm, 1000);      // far more than a tile can make
  CHECK(!cheap.boosted);
  CHECK(asked.boosted);
  CHECK(xy_error(to_xy(light_of(asked.levels)), warm) < 1e-6);
  CHECK(std::fabs(asked.lumens - max_lumens(warm)) < 1e-6);
  for (int g = 0; g < kGroups; ++g) CHECK(asked.levels[g] <= kGroupTable[g].cap + 1e-9);
  // More light than the cheapest mix could reach alone: the warm LED was the limit there.
  CHECK(cheap.levels[kWarm] > 0 && asked.lumens > kGroupTable[kWarm].cap / (cheap.levels[kWarm] / cheap.lumens) * 1.2);
  CHECK(asked.levels[kAmber] > 0);        // amber joins cool white for warm light
}

TEST(boost_blends_smoothly) {
  const Xy warm = planck_xy(2700);
  double last = 0;
  for (double lm = 1; lm < max_lumens(warm); lm += 2) {
    const Mix m = mix(warm, lm);
    CHECK(std::fabs(m.lumens - lm) < 1e-6);   // gets exactly what it asks for, up to the max
    CHECK(m.milliamps >= last - 1e-9);         // current never drops as light rises
    last = m.milliamps;
  }
}

TEST(sun_disc_leans_toward_the_sun) {
  const auto& face = dome2v::kFaceTable[20];
  const auto dirs = cool_led_directions(face.vertices, 0);
  // Every LED direction lies inside the face (closer to its centre than any vertex is).
  double reach = 0;
  for (const auto& v : face.vertices) reach = std::max(reach, angle_between(v, face.centre));
  for (const auto& d : dirs) CHECK(angle_between(d, face.centre) < reach);
  // The sun on one LED: that LED is the brightest, the total stays the same.
  const auto c = cool_spread(0.4, dirs, dirs[3], 1.0);
  double total = 0;
  for (double x : c) total += x;
  CHECK(std::fabs(total - 2.0) < 1e-6);
  for (int k = 0; k < 5; ++k) CHECK(c[3] >= c[k]);
  CHECK(c[3] > 0.4);
  const auto even = cool_spread(0.4, dirs, dirs[3], 0.0);
  for (double x : even) CHECK(std::fabs(x - 0.4) < 1e-6);
}

TEST(solstice_noon_is_full_blast) {
  const auto sun = sun_at(29.1, 172, 0);
  const auto f = build_frame(sun, default_tile_map(), DomeSettings{}, 29.1);
  const auto best = max_lumens(planck_xy(5000));
  CHECK(std::fabs(best - full_white_lumens()) < 1e-9);
  // The sun's tile: every cool LED at 100 %.
  bool found = false;
  const auto map = default_tile_map();
  for (std::size_t p = 0; p < kPorts; ++p)
    for (std::size_t t = 0; t < map[p].size(); ++t)
      if (map[p][t] == f.sun_face) {
        found = true;
        for (int out : {0, 2, 5, 7, 13}) CHECK(f.frame.tiles[p][t][out] == 65535);
      }
  CHECK(found);
}

TEST(green_flash_at_sunset) {
  const SkySettings s{};
  const dome2v::Direction west{270, 5};
  // The sun's upper edge (-0.27 deg) just below the horizon, in the evening: the sun face is green.
  const auto flash = sky_tile({-0.30, 270, 6.5}, west, true, s, 29.1);
  CHECK(flash.level > 0.1);
  CHECK(xy_error(flash.xy, {0.280, 0.600}) < 1e-9);
  // Not before the edge, not after the band, not on other faces, not at sunrise.
  CHECK(xy_error(sky_tile({-0.20, 270, 6.5}, west, true, s, 29.1).xy, {0.280, 0.600}) > 0.05);
  CHECK(xy_error(sky_tile({-0.40, 270, 6.5}, west, true, s, 29.1).xy, {0.280, 0.600}) > 0.05);
  CHECK(xy_error(sky_tile({-0.30, 270, 6.5}, west, false, s, 29.1).xy, {0.280, 0.600}) > 0.05);
  CHECK(xy_error(sky_tile({-0.30, 90, -6.5}, {90, 5}, true, s, 29.1).xy, {0.280, 0.600}) > 0.05);
  // It lasts long enough to see: about 15 s at 29 deg N (the sun sinks about 0.22 deg a minute).
  const double seconds = s.green_flash_band_deg / (15 * std::cos(29.1 * 3.14159265358979323846 / 180)) * 3600;
  CHECK(seconds > 10 && seconds < 30);
}

TEST(full_power_from_morning_to_afternoon) {
  SkySettings s{};
  // The tile straight at the sun, so only the daylight level changes with elevation.
  const auto level = [&](double el) { return sky_tile({el, 180, 0}, {180, el}, false, s, 29.1).level; };
  const double full = level(84);
  CHECK(std::fabs(level(30) - full) < 1e-9);  // full power from 30 deg up
  CHECK(std::fabs(level(45) - full) < 1e-9);
  CHECK(level(20) < full * 0.9);              // still ramps at low sun
  CHECK(level(10) < level(20));
  s.full_power_elevation_deg = 0;              // the old curve: full only near the solstice noon
  CHECK(level(45) < full * 0.9);
}

TEST(focus_moves_light_toward_the_sun) {
  const std::vector<TileRequest> tiles = {{40, 100, 50}, {40, 100, 5}, {40, 100, 90}, {40, 80, 20}};
  const auto sum = [](const std::vector<double>& v) { double t = 0; for (double x : v) t += x; return t; };
  const auto none = focus_toward_sun(tiles, 0);
  for (std::size_t i = 0; i < tiles.size(); ++i) CHECK(std::fabs(none[i] - 40) < 1e-9);
  const auto hard = focus_toward_sun(tiles, 1);
  CHECK(std::fabs(sum(hard) - 160) < 1e-9);  // same total light
  CHECK(std::fabs(hard[1] - 100) < 1e-9);    // nearest the sun: full
  CHECK(std::fabs(hard[3] - 60) < 1e-9);     // next: the rest (its own max is 80)
  CHECK(hard[0] == 0 && hard[2] == 0);       // far tiles: dark
  const auto half = focus_toward_sun(tiles, 0.5);
  CHECK(std::fabs(sum(half) - 160) < 1e-9);
  CHECK(std::fabs(half[1] - 70) < 1e-9);
}

TEST(focus_puts_sun_tiles_at_full_in_the_morning) {
  DomeSettings s{};
  const auto map = default_tile_map();
  const SunPosition sun{15, 100, -4};
  s.kappa = 0;
  const auto plain = build_frame(sun, map, s, 29.1);
  s.kappa = 1;
  const auto sharp = build_frame(sun, map, s, 29.1);
  const auto& face_tile = [&](const DomeFrame& f) {
    for (std::size_t p = 0; p < kPorts; ++p)
      for (std::size_t i = 0; i < map[p].size(); ++i)
        if (map[p][i] == sharp.sun_face) return f.frame.tiles[p][i];
    return TileValues{};
  };
  // Cool LEDs of the sun face are brighter with focus, and fewer tiles are lit.
  CHECK(face_tile(sharp)[0] + face_tile(sharp)[2] > face_tile(plain)[0] + face_tile(plain)[2]);
  CHECK(sharp.lit_tiles < plain.lit_tiles);
  CHECK(std::fabs(sharp.milliamps - plain.milliamps) < 0.25 * plain.milliamps);  // about the same power
}

TEST(full_power_hours_are_full_with_gamma) {
  DomeSettings s{};
  s.perceptual_gamma = 2.5;
  const auto map = default_tile_map();
  for (const double el : {30.0, 45.0, 84.0}) {
    const auto f = build_frame({el, 180, 0}, map, s, 29.1);
    DomeSettings linear = s;
    linear.perceptual_gamma = 1;
    const auto g = build_frame({el, 180, 0}, map, linear, 29.1);
    std::size_t tiles = 0;
    for (const auto& port : map) tiles += port.size();
    // Every tile is lit and at level 1, so gamma changes nothing: the same frame and current.
    CHECK(f.lit_tiles == static_cast<int>(tiles));
    CHECK(std::fabs(f.milliamps - g.milliamps) < 1e-6 * g.milliamps);
    CHECK(f.frame.tiles == g.frame.tiles);
  }
}

TEST(white_tolerance_gives_more_light_inside_the_circle) {
  const Xy white = planck_xy(5000);
  const auto uv = [](Xy p) { const double d = -2 * p.x + 12 * p.y + 3; return std::array<double, 2>{4 * p.x / d, 6 * p.y / d}; };
  CHECK(brightest_nearby(white, 0).x == white.x);  // 0 = exact colour
  double last = max_lumens(white);
  for (const double tol : {0.002, 0.004, 0.006}) {
    const Xy b = brightest_nearby(white, tol);
    const auto a = uv(white), c = uv(b);
    CHECK(std::hypot(a[0] - c[0], a[1] - c[1]) <= tol * 1.001);  // stays inside the circle
    const double lm = max_lumens(b);
    CHECK(lm >= last - 1e-9);                                    // more room, at least as much light
    last = lm;
  }
  CHECK(full_white_lumens(0.004) > 1.05 * full_white_lumens(0));  // a real gain at 0.004
  CHECK(full_white_lumens(0) == max_lumens(white));
}

int main() { return gaitian::test::run_all(); }
