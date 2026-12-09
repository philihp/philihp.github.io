// Turn a target colour and amount of light into levels for the tile's LED groups.
//
// The mixer picks the mix that makes the colour with the least current: with
// three colour equations, the cheapest mix always uses at most three groups,
// so it tries every set of three and keeps the cheapest one with no negative
// level. A colour outside what the LEDs can make is moved toward 5000 K white
// until it can be made.
//
// The cheapest mix runs out when one group reaches its cap (often the single
// warm 2900 K LED at sunrise and sunset). Past that point the mixer blends
// toward the brightest mix of the same colour: it fills other groups up to
// their caps (amber and cool white together make a warm white, plus ember and
// red), trading current for light. Only when even that mix is not enough does
// the light drop, with the colour kept.
#pragma once

#include <array>

#include "color.hpp"

namespace gaitian {

using Levels = std::array<double, kGroups>;  // PWM fraction per group, 0..cap

struct Mix {
  Levels levels{};
  double lumens = 0;     // light actually made
  double milliamps = 0;  // current drawn by the tile
  bool desaturated = false;
  bool boosted = false;  // went past the cheapest mix to reach the light asked for
};

// Most light the tile can make at this colour (all groups within their caps).
double max_lumens(Xy target);

// The colour within `tolerance_duv` of `target` (a circle in CIE 1960 uv) where the
// tile makes the most light. Returns `target` when the tolerance is 0. People start
// to see a tint at about 0.002-0.003; LED makers bin to about 0.003.
Xy brightest_nearby(Xy target, double tolerance_duv);

// A tile's "full": the most light it can make as 5000 K white, allowing the white to
// move by up to `tolerance_duv`. Sky levels are fractions of this.
double full_white_lumens(double tolerance_duv = 0);

Mix mix(Xy target, double lumens);

// The colour and light a set of levels makes (to check the mixer).
Xyz light_of(const Levels& levels);

}  // namespace gaitian
