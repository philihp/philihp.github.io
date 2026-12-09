// The sky on each tile, from the sun's position and the tile's direction.
//
// Midday: every tile is lit near full, the sun's tile at full blast: at the
// summer solstice noon that is the high-water mark (all cool white plus part
// of the warm white, the most light a tile makes as 5000 K white).
// Low sun: light falls off with the angle from the sun and leans toward the
// horizon on the sun's side; that side turns warm, the far side dim blue, and
// tiles below a threshold turn off, so only part of the sky is lit.
// After sunset: a red glow near the rim under the sun that fades out by the
// end of civil twilight, a faint pink band on the far side, then night.
// The tile nearest the sun is the sun disc; it shows a short green flash as
// the sun's upper edge sets.
//
// Version 1: the shapes and numbers are a starting point to tune by eye.
#pragma once

#include "color.hpp"
#include "dome2v.hpp"
#include "sun.hpp"

namespace gaitian {

struct SkySettings {
  double sunset_lift = 0.7;      // exponent on daylight level: < 1 keeps low-sun light visible
  // Full power (the high-water mark) whenever the sun is at least this high. At 29 N,
  // 30 deg gives about 9 h of full power in June, 7 h in March and 4 h in December.
  // 0 = full power only at the summer-solstice noon (light follows the real sun).
  double full_power_elevation_deg = 30;
  double sunset_glow = 0.12;     // glow strength around sunset, 0..1 of full
  double twilight_end_deg = -6;  // civil twilight
  double off_below = 0.004;      // tiles dimmer than this (of full) are off
  bool green_flash = true;
  double green_flash_band_deg = 0.06;  // how long the flash lasts, in degrees of sun travel
};

struct TileLight {
  Xy xy;
  double level;  // 0..1 of the tile's full light
};

// Angle between two directions, degrees.
double angle_between(dome2v::Direction a, dome2v::Direction b);

// Light for one tile. `sun_face` marks the face nearest the sun.
TileLight sky_tile(const SunPosition& sun, dome2v::Direction tile, bool sun_face, const SkySettings& s,
                   double latitude_deg);

}  // namespace gaitian
