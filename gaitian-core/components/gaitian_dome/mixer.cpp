#include "mixer.hpp"
#include "small_cache.hpp"

#include <array>
#include <cstdint>
#include <cstring>

#include <algorithm>
#include <cmath>
#include <optional>

namespace gaitian {

namespace {

// Light of one group at full PWM.
Xyz group_xyz(int g) { return to_xyz(kGroupTable[g].xy, kGroupTable[g].lumens); }

// Solve a 3x3 system by Cramer's rule. Columns are the three groups.
std::optional<std::array<double, 3>> solve3(const std::array<Xyz, 3>& c, Xyz t) {
  const auto det = [](Xyz a, Xyz b, Xyz d) {
    return a.X * (b.Y * d.Z - b.Z * d.Y) - b.X * (a.Y * d.Z - a.Z * d.Y) + d.X * (a.Y * b.Z - a.Z * b.Y);
  };
  const double d = det(c[0], c[1], c[2]);
  if (std::fabs(d) < 1e-9) return std::nullopt;
  return std::array<double, 3>{det(t, c[1], c[2]) / d, det(c[0], t, c[2]) / d, det(c[0], c[1], t) / d};
}

struct PerLumen {
  Levels levels{};
  double milliamps = 0;
};

// Cheapest non-negative mix for one lumen of colour `xy`, if the LEDs can make it.
std::optional<PerLumen> cheapest(Xy xy) {
  const Xyz t = to_xyz(xy, 1);
  std::optional<PerLumen> best;
  for (int a = 0; a < kGroups; ++a)
    for (int b = a + 1; b < kGroups; ++b)
      for (int c = b + 1; c < kGroups; ++c) {
        const auto w = solve3({group_xyz(a), group_xyz(b), group_xyz(c)}, t);
        if (!w || (*w)[0] < -1e-12 || (*w)[1] < -1e-12 || (*w)[2] < -1e-12) continue;
        PerLumen p;
        const int g[3] = {a, b, c};
        for (int k = 0; k < 3; ++k) {
          p.levels[g[k]] = std::max(0.0, (*w)[k]);
          p.milliamps += p.levels[g[k]] * kGroupTable[g[k]].milliamps;
        }
        if (!best || p.milliamps < best->milliamps) best = p;
      }
  return best;
}

// Brightest mix of exactly this colour within the caps. A best mix has at
// most two groups strictly between 0 and their cap (two colour equations), so
// try every pair as the free groups with every other group at 0 or at its cap.
std::optional<Levels> brightest_uncached(Xy xy) {
  const double kx = xy.x / xy.y, kz = (1 - xy.x - xy.y) / xy.y;
  std::array<double, kGroups> a{}, b{}, y{};
  for (int g = 0; g < kGroups; ++g) {
    const Xyz c = group_xyz(g);
    a[g] = c.X - kx * c.Y;  // sum a*l = 0 keeps X/Y
    b[g] = c.Z - kz * c.Y;  // sum b*l = 0 keeps Z/Y
    y[g] = c.Y;
  }
  std::optional<Levels> best;
  double best_y = 0;
  for (int i = 0; i < kGroups; ++i)
    for (int j = i + 1; j < kGroups; ++j) {
      const double det = a[i] * b[j] - a[j] * b[i];
      if (std::fabs(det) < 1e-12) continue;
      for (unsigned mask = 0; mask < (1u << kGroups); ++mask) {
        if (mask & ((1u << i) | (1u << j))) continue;
        Levels l{};
        double ra = 0, rb = 0;
        for (int g = 0; g < kGroups; ++g)
          if (mask & (1u << g)) l[g] = kGroupTable[g].cap, ra -= a[g] * l[g], rb -= b[g] * l[g];
        l[i] = (ra * b[j] - a[j] * rb) / det;
        l[j] = (a[i] * rb - ra * b[i]) / det;
        if (l[i] < -1e-9 || l[j] < -1e-9 || l[i] > kGroupTable[i].cap + 1e-9 || l[j] > kGroupTable[j].cap + 1e-9) continue;
        l[i] = std::clamp(l[i], 0.0, kGroupTable[i].cap);
        l[j] = std::clamp(l[j], 0.0, kGroupTable[j].cap);
        double total = 0;
        for (int g = 0; g < kGroups; ++g) total += y[g] * l[g];
        if (total > best_y) best_y = total, best = l;
      }
    }
  return best;
}

// The colour the mixer will actually make for a target (moved toward white if
// the LEDs cannot make it).
// The brightest mix for a colour, kept for recent colours: many tiles share a colour in
// a frame, and the same colours come back frame after frame. Exact match only.
struct XyKey {
  double x, y;
  bool operator==(const XyKey& o) const { return x == o.x && y == o.y; }
};
std::uint64_t hash_xy(const XyKey& k) {
  std::uint64_t bx, by;
  std::memcpy(&bx, &k.x, sizeof bx);
  std::memcpy(&by, &k.y, sizeof by);
  return ((bx * 0x9E3779B97F4A7C15ull) ^ (by * 0xC2B2AE3D27D4EB4Full)) >> 40;
}

std::optional<Levels> brightest(Xy xy) {
  static SmallCache<XyKey, std::optional<Levels>, 32, 4> cache;
  return cache.get({xy.x, xy.y}, hash_xy, [](const XyKey& k) { return brightest_uncached({k.x, k.y}); });
}

Xy reachable(Xy target, bool* moved) {
  if (cheapest(target)) return target;
  const Xy white = kGroupTable[kCool].xy;
  double lo = 0, hi = 1;
  for (int i = 0; i < 30; ++i) {
    const double mid = (lo + hi) / 2;
    (cheapest({target.x + (white.x - target.x) * mid, target.y + (white.y - target.y) * mid}) ? hi : lo) = mid;
  }
  if (moved) *moved = true;
  return {target.x + (white.x - target.x) * hi, target.y + (white.y - target.y) * hi};
}

double lumens_of(const Levels& l) {
  double s = 0;
  for (int g = 0; g < kGroups; ++g) s += kGroupTable[g].lumens * l[g];
  return s;
}

double milliamps_of(const Levels& l) {
  double s = 0;
  for (int g = 0; g < kGroups; ++g) s += kGroupTable[g].milliamps * l[g];
  return s;
}

}  // namespace

double max_lumens(Xy target) {
  // Many tiles share a colour in a frame, and colours come back frame after frame.
  static SmallCache<XyKey, double, 64, 4> cache;
  return cache.get({target.x, target.y}, hash_xy, [](const XyKey& k) {
    const auto b = brightest(reachable({k.x, k.y}, nullptr));
    return b ? lumens_of(*b) : 0.0;
  });
}

namespace {
struct Uv {
  double u, v;
};
Uv to_uv(Xy p) {
  const double d = -2 * p.x + 12 * p.y + 3;
  return {4 * p.x / d, 6 * p.y / d};
}
Xy uv_to_xy(Uv q) {
  const double d = 2 * q.u - 8 * q.v + 4;
  return {3 * q.u / d, 2 * q.v / d};
}

// Pattern search over the disc. The most light a tile can make is a quasi-concave
// function of the colour (the set of colours reachable at a given light is convex), so
// a compass search from the centre finds the best point.
Uv search_disc(Uv centre, double r) {
  const auto value = [&](Uv q) {
    const double du = q.u - centre.u, dv = q.v - centre.v;
    return du * du + dv * dv <= r * r * (1 + 1e-9) ? max_lumens(uv_to_xy(q)) : -1.0;
  };
  Uv best = centre;
  double best_v = value(best);
  for (double step = r / 2; step > r / 64; step /= 2) {
    for (bool moved = true; moved;) {
      moved = false;
      for (const Uv d : {Uv{step, 0}, Uv{-step, 0}, Uv{0, step}, Uv{0, -step},
                         Uv{step * 0.7071, step * 0.7071}, Uv{-step * 0.7071, step * 0.7071},
                         Uv{step * 0.7071, -step * 0.7071}, Uv{-step * 0.7071, -step * 0.7071}}) {
        const Uv q{best.u + d.u, best.v + d.v};
        const double qv = value(q);
        if (qv > best_v + 1e-9) {
          best = q;
          best_v = qv;
          moved = true;
        }
      }
    }
  }
  return best;
}
}  // namespace

Xy brightest_nearby(Xy target, double tolerance_duv) {
  if (tolerance_duv <= 0) return target;
  // The best shift changes slowly with the colour, so keep it per colour rounded to
  // 0.0005 in x and y (and per tolerance), and apply that shift to the exact colour.
  struct Key {
    std::int32_t qx, qy;
    double tol;
    bool operator==(const Key& o) const { return qx == o.qx && qy == o.qy && tol == o.tol; }
  };
  static SmallCache<Key, Uv, 64, 4> cache;
  const Key key{static_cast<std::int32_t>(std::lround(target.x * 2000)),
                static_cast<std::int32_t>(std::lround(target.y * 2000)), tolerance_duv};
  const Uv shift = cache.get(
      key, [](const Key& k) { return static_cast<std::uint64_t>(k.qx) * 73856093u ^ static_cast<std::uint64_t>(k.qy) * 19349663u; },
      [](const Key& k) {
        const Uv c = to_uv({k.qx / 2000.0, k.qy / 2000.0});
        const Uv b = search_disc(c, k.tol);
        return Uv{b.u - c.u, b.v - c.v};
      });
  const Uv t = to_uv(target);
  return uv_to_xy({t.u + shift.u, t.v + shift.v});
}

double full_white_lumens(double tolerance_duv) {
  static double tol = -1, value = 0;
  if (tol != tolerance_duv) {
    tol = tolerance_duv;
    value = max_lumens(brightest_nearby(planck_xy(5000), tolerance_duv));
  }
  return value;
}

Xyz light_of(const Levels& levels) {
  Xyz s{0, 0, 0};
  for (int g = 0; g < kGroups; ++g) {
    const Xyz c = group_xyz(g);
    s = {s.X + c.X * levels[g], s.Y + c.Y * levels[g], s.Z + c.Z * levels[g]};
  }
  return s;
}

Mix mix(Xy target, double lumens) {
  Mix out;
  if (lumens <= 0) return out;
  const Xy xy = reachable(target, &out.desaturated);
  const PerLumen per = *cheapest(xy);

  // Most light the cheapest mix can make before a group hits its cap.
  double cheap_max = lumens;
  for (int g = 0; g < kGroups; ++g)
    if (per.levels[g] > 0) cheap_max = std::min(cheap_max, kGroupTable[g].cap / per.levels[g]);

  if (lumens <= cheap_max) {
    for (int g = 0; g < kGroups; ++g) out.levels[g] = per.levels[g] * lumens;
  } else {
    // Blend from the cheapest mix at its limit toward the brightest mix of the
    // same colour. Both make this colour, so every blend does too.
    const auto bright = brightest(xy);
    const double bright_lm = bright ? lumens_of(*bright) : cheap_max;
    const double want = std::min(lumens, bright_lm);
    const double t = bright_lm > cheap_max ? (want - cheap_max) / (bright_lm - cheap_max) : 0;
    for (int g = 0; g < kGroups; ++g)
      out.levels[g] = (1 - t) * per.levels[g] * cheap_max + t * (bright ? (*bright)[g] : per.levels[g] * cheap_max);
    out.boosted = t > 0;
  }
  out.lumens = lumens_of(out.levels);
  out.milliamps = milliamps_of(out.levels);
  return out;
}

}  // namespace gaitian
