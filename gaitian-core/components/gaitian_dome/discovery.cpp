#include "discovery.hpp"

#include <algorithm>
#include <cmath>

namespace gaitian {

Slot slot_of(std::size_t index, std::size_t max_chain) {
  return {static_cast<std::uint8_t>(index / max_chain), static_cast<std::uint8_t>(index % max_chain)};
}

std::size_t index_of(Slot s, std::size_t max_chain) { return s.port * max_chain + s.position; }

TileValues marker_tile() {
  TileValues v{};
  v[3] = 0x4000;   // red, D1, the tile's apex
  v[8] = 0x3000;   // blue, D5, right base corner (LED side)
  v[14] = 0x3000;  // green, D9, left base corner (LED side)
  for (int out : {0, 2, 5, 7, 13}) v[out] = 0x0400;  // a little cool white, so the tile reads as lit
  return v;
}

TileValues dark_tile() { return TileValues{}; }

Frame map_frame(const std::vector<bool>& lit, std::size_t max_chain) {
  Frame f;
  for (std::size_t p = 0; p < kPorts; ++p)
    for (std::size_t i = 0; i < max_chain; ++i) {
      const std::size_t s = p * max_chain + i;
      f.tiles[p].push_back(s < lit.size() && lit[s] ? marker_tile() : dark_tile());
    }
  return f;
}

// ---- Binary tree -------------------------------------------------------------

std::optional<Slot> TreeSession::found() const {
  if (candidates.size() != 1) return std::nullopt;
  return slot_of(candidates.front(), max_chain);
}

std::vector<bool> TreeSession::lit() const {
  std::vector<bool> on(slot_count(max_chain), false);
  const std::size_t half = (candidates.size() + 1) / 2;
  for (std::size_t k = 0; k < half; ++k) on[candidates[k]] = true;
  return on;
}

void TreeSession::answer(bool tile_was_lit) {
  if (done()) return;
  const std::size_t half = (candidates.size() + 1) / 2;
  if (tile_was_lit)
    candidates.resize(half);
  else
    candidates.erase(candidates.begin(), candidates.begin() + static_cast<long>(half));
  ++questions;
}

TreeSession start_tree(std::size_t max_chain, const std::vector<std::uint16_t>& skip) {
  TreeSession t{{}, max_chain};
  for (std::size_t s = 0; s < slot_count(max_chain); ++s)
    if (std::find(skip.begin(), skip.end(), s) == skip.end()) t.candidates.push_back(static_cast<std::uint16_t>(s));
  return t;
}

int questions_needed(std::size_t n) {
  int q = 0;
  while ((std::size_t{1} << q) < n) ++q;
  return q;
}

// ---- Photo codes -----------------------------------------------------------------

std::uint16_t slot_code(std::size_t index) {
  const auto c = static_cast<std::uint16_t>(index + 1);
  return static_cast<std::uint16_t>(c ^ (c >> 1));
}

int code_bits(std::size_t max_chain) {
  int b = 0;
  while ((std::size_t{1} << b) <= slot_count(max_chain)) ++b;  // codes run 1 .. slot_count
  return b;
}

Frame code_frame(int k, std::size_t max_chain) {
  std::vector<bool> lit(slot_count(max_chain));
  for (std::size_t s = 0; s < lit.size(); ++s) lit[s] = (slot_code(s) >> k) & 1;
  return map_frame(lit, max_chain);
}

std::optional<std::size_t> decode(std::uint16_t g, std::size_t max_chain) {
  std::uint16_t c = g;
  for (int shift = 1; shift < 16; shift <<= 1) c = static_cast<std::uint16_t>(c ^ (c >> shift));
  if (c == 0 || c > slot_count(max_chain)) return std::nullopt;
  return std::size_t{c} - 1;
}

// ---- Orientation -------------------------------------------------------------------

namespace {
constexpr double kRad = 3.14159265358979323846 / 180;

// Position as seen from below, looking up: north up, east on the left.
std::array<double, 2> view(dome2v::Direction d) {
  const double r = 90 - d.elevation_deg;
  return {-r * std::sin(d.azimuth_deg * kRad), r * std::cos(d.azimuth_deg * kRad)};
}

int index_in(const std::array<int, 3>& a, int v) {
  return static_cast<int>(std::find(a.begin(), a.end(), v) - a.begin());
}
}  // namespace

std::array<int, 3> canonical_corners(const dome2v::Face& face) {
  const auto& v = face.vertices;
  int top = 0;
  for (int k = 1; k < 3; ++k) {
    const double de = v[k].elevation_deg - v[top].elevation_deg;
    if (de > 1e-6 || (std::fabs(de) <= 1e-6 && v[k].azimuth_deg < v[top].azimuth_deg)) top = k;
  }
  const int a = (top + 1) % 3, b = (top + 2) % 3;
  const auto p0 = view(v[top]), pa = view(v[a]), pb = view(v[b]);
  const double area = (pa[0] - p0[0]) * (pb[1] - p0[1]) - (pa[1] - p0[1]) * (pb[0] - p0[0]);
  return area < 0 ? std::array<int, 3>{top, a, b} : std::array<int, 3>{top, b, a};  // clockwise = negative area
}

Orientation orientation_from(const dome2v::Face& face, int red_corner, bool clockwise) {
  const auto c = canonical_corners(face);
  const int red = c[red_corner % 3];
  const int green = c[(red_corner + (clockwise ? 1 : 2)) % 3];
  const int blue = 3 - red - green;
  const bool mirror = blue != (red + 1) % 3;  // unmirrored: apex at face[r], blue (B) at face[r + 1]
  return static_cast<Orientation>(red + (mirror ? 3 : 0));
}

OrientationAnswers answers_for(const dome2v::Face& face, Orientation o) {
  const int red = o % 3;
  const bool mirror = o >= 3;
  const int green = (red + (mirror ? 1 : 2)) % 3;  // C, the left base corner
  const auto c = canonical_corners(face);
  const int at = index_in(c, red);
  return {at, c[(at + 1) % 3] == green};
}

}  // namespace gaitian
