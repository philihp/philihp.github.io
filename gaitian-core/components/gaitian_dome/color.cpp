#include "color.hpp"

#include <algorithm>
#include <numeric>

namespace gaitian {

Xy planck_xy(double t) {
  t = std::clamp(t, 1667.0, 25000.0);
  const double t1 = 1e3 / t, t2 = t1 * t1, t3 = t2 * t1;  // in units of 1000 K
  const double x = t <= 4000 ? -0.2661239 * t3 - 0.2343589 * t2 + 0.8776956 * t1 + 0.179910
                             : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t1 + 0.240390;
  const double x2 = x * x, x3 = x2 * x;
  const double y = t <= 2222   ? -1.1063814 * x3 - 1.34811020 * x2 + 2.18555832 * x - 0.20219683
                   : t <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867
                               : 3.0817580 * x3 - 5.87338670 * x2 + 3.75112997 * x - 0.37001483;
  return {x, y};
}

std::array<double, 3> to_linear_srgb(Xyz c) {
  return {3.2406 * c.X - 1.5372 * c.Y - 0.4986 * c.Z,
          -0.9689 * c.X + 1.8758 * c.Y + 0.0415 * c.Z,
          0.0557 * c.X - 0.2040 * c.Y + 1.0570 * c.Z};
}

double tile_max_lumens() {
  return std::accumulate(kGroupTable.begin(), kGroupTable.end(), 0.0,
                         [](double s, const GroupInfo& g) { return s + g.lumens * g.cap; });
}

}  // namespace gaitian
