// Map mode: find where every tile sits on the dome, and which way it is turned.
//
// Before the tile map exists the controller does not know how long each chain
// is, so it works on "slots": port 0..15 x position 0..max_chain-1. A slot with
// no tile behind it simply shows nothing.
//
// Two ways to identify tiles:
//
// 1. Binary tree, by hand. Look at one tile on the dome. The controller lights
//    half of the slots still possible; you answer "lit" or "dark" with the
//    D-pad; half are ruled out each time. 16 x 10 slots take 8 answers.
//    Then you give the face number (from the printed dome map) and two answers
//    about the coloured corner LEDs, and the tile is mapped.
//
// 2. Photo codes, all at once. The controller shows a fixed sequence: every
//    slot lit (to find the tiles), then one frame per bit of each slot's Gray
//    code. A photo of each frame from the same spot under the dome gives every
//    tile's code, so its slot. The orientation frame shows the corner colours.
//
// A lit tile shows its corner markers: red at its apex (D1), blue at the right
// base corner (D5), green at the left base corner (D9), as seen on the LED side.
#pragma once

#include <array>
#include <cstdint>
#include <optional>
#include <vector>

#include "dome2v.hpp"
#include "tile_geometry.hpp"
#include "tile_protocol.hpp"

namespace gaitian {

struct Slot {
  std::uint8_t port;
  std::uint8_t position;
  bool operator==(const Slot& o) const { return port == o.port && position == o.position; }
};

constexpr std::size_t slot_count(std::size_t max_chain) { return kPorts * max_chain; }
Slot slot_of(std::size_t index, std::size_t max_chain);
std::size_t index_of(Slot s, std::size_t max_chain);

// The look of a tile in map mode.
TileValues marker_tile();  // red apex, green and blue base corners, a little cool white
TileValues dark_tile();

// A frame where the slots in `lit` show their markers and all others are dark.
Frame map_frame(const std::vector<bool>& lit, std::size_t max_chain);

// ---- Binary tree (by hand) -------------------------------------------------
struct TreeSession {
  std::vector<std::uint16_t> candidates;  // slot indexes still possible
  std::size_t max_chain;
  std::size_t questions = 0;

  bool done() const { return candidates.size() <= 1; }
  std::optional<Slot> found() const;
  // The slots to light for the next question: the first half of the candidates.
  std::vector<bool> lit() const;
  // Your tile was lit (true) or dark (false).
  void answer(bool tile_was_lit);
};

TreeSession start_tree(std::size_t max_chain, const std::vector<std::uint16_t>& skip = {});
int questions_needed(std::size_t candidates);  // ceil(log2(n))

// ---- Photo codes ------------------------------------------------------------
// Code of a slot: Gray code of index + 1, so no tile is dark in every frame.
std::uint16_t slot_code(std::size_t index);
int code_bits(std::size_t max_chain);
// Frame k of the code sequence (k = 0 .. code_bits-1): slots whose code has bit k set.
Frame code_frame(int k, std::size_t max_chain);
// The slot index a tile's observed bits decode to, or nothing for a bad code.
std::optional<std::size_t> decode(std::uint16_t observed_bits, std::size_t max_chain);

// ---- Orientation ------------------------------------------------------------
// A face's corners in a fixed order a person can find from below: corner 0 is
// the highest (nearest the zenith; the lowest azimuth wins a tie), then 1 and 2
// going clockwise as seen from below, looking up (north up, east on the left).
std::array<int, 3> canonical_corners(const dome2v::Face& face);

// From two observations of the lit tile: which canonical corner shows red
// (0..2), and whether red -> green -> blue runs clockwise as seen from below.
Orientation orientation_from(const dome2v::Face& face, int red_corner, bool red_green_blue_clockwise);

// The answers a person would give for a tile mounted with orientation `o`
// (used by the tests and the simulator).
struct OrientationAnswers {
  int red_corner;
  bool clockwise;
};
OrientationAnswers answers_for(const dome2v::Face& face, Orientation o);

}  // namespace gaitian
