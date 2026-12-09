// Map mode harness: a virtual dome wired at random, observed only through the
// hardware simulator (what a person or a camera would see), mapped back by the
// binary tree and by the photo codes, with orientations from the two questions.
#include <algorithm>
#include <numeric>
#include <random>

#include "../components/gaitian_dome/discovery.hpp"
#include "check.hpp"
#include "hw_sim.hpp"

using namespace gaitian;

namespace {

constexpr std::size_t kMaxChain = 10;

// A random install: the 40 faces split into chains on random ports, random orientations.
struct Install {
  std::array<std::size_t, kPorts> lengths{};
  std::array<Slot, dome2v::kFaces> slot_of_face{};
  std::array<Orientation, dome2v::kFaces> orient{};
};

Install random_install(std::mt19937& rng) {
  Install in;
  std::vector<int> faces(dome2v::kFaces);
  std::iota(faces.begin(), faces.end(), 0);
  std::shuffle(faces.begin(), faces.end(), rng);
  std::vector<int> ports(kPorts);
  std::iota(ports.begin(), ports.end(), 0);
  std::shuffle(ports.begin(), ports.end(), rng);
  std::size_t next = 0, k = 0;
  while (next < faces.size()) {
    const std::size_t len = std::min<std::size_t>(std::uniform_int_distribution<int>(3, kMaxChain)(rng), faces.size() - next);
    const int port = ports[k++];
    in.lengths[port] = len;
    for (std::size_t i = 0; i < len; ++i)
      in.slot_of_face[faces[next + i]] = {static_cast<std::uint8_t>(port), static_cast<std::uint8_t>(i)};
    next += len;
  }
  std::uniform_int_distribution<int> o(0, 5);
  for (auto& x : in.orient) x = static_cast<Orientation>(o(rng));
  return in;
}

// Send a frame (sized for kMaxChain slots per port) through the simulated hardware
// and say, for each face, whether its tile shows the markers.
std::array<bool, dome2v::kFaces> observe(const Install& in, const Frame& f) {
  sim::Controller hw(in.lengths);
  const Job job{{{Segment::Kind::kFrame, &f, 0}}, kMaxChain};
  std::vector<std::uint8_t> buf(kSamplesPerCycle * 64);
  for (Cursor at; !done(job, at);) {
    const auto r = fill(job, at, buf.data(), buf.size());
    hw.run(buf.data(), r.bytes);
    at = r.next;
  }
  std::array<bool, dome2v::kFaces> lit{};
  for (std::size_t face = 0; face < dome2v::kFaces; ++face) {
    const Slot s = in.slot_of_face[face];
    lit[face] = hw.chains[s.port][s.position].shown[3] > 0;  // red marker on
  }
  return lit;
}

}  // namespace

TEST(codes_round_trip) {
  for (std::size_t s = 0; s < slot_count(kMaxChain); ++s) {
    const auto d = decode(slot_code(s), kMaxChain);
    CHECK(d && *d == s);
    CHECK(slot_code(s) != 0);
    CHECK(slot_code(s) < (1u << code_bits(kMaxChain)));
  }
  CHECK(code_bits(kMaxChain) == 8);  // 160 slots
}

TEST(orientation_questions_identify_all_six) {
  for (const auto& face : dome2v::kFaceTable) {
    const auto c = canonical_corners(face);
    CHECK(c[0] != c[1] && c[1] != c[2] && c[0] != c[2]);
    for (Orientation o = 0; o < 6; ++o) {
      const auto a = answers_for(face, o);
      CHECK(orientation_from(face, a.red_corner, a.clockwise) == o);
    }
  }
}

TEST(binary_tree_maps_a_random_dome) {
  std::mt19937 rng(11);
  for (int round = 0; round < 3; ++round) {
    const Install in = random_install(rng);
    for (std::size_t face = 0; face < dome2v::kFaces; ++face) {
      TreeSession t = start_tree(kMaxChain);
      while (!t.done()) t.answer(observe(in, map_frame(t.lit(), kMaxChain))[face]);
      CHECK(t.found() && *t.found() == in.slot_of_face[face]);
      CHECK(static_cast<int>(t.questions) <= questions_needed(slot_count(kMaxChain)));
      // The two corner questions give the orientation back.
      const auto a = answers_for(dome2v::kFaceTable[face], in.orient[face]);
      CHECK(orientation_from(dome2v::kFaceTable[face], a.red_corner, a.clockwise) == in.orient[face]);
    }
  }
}

TEST(photo_codes_map_a_random_dome) {
  std::mt19937 rng(5);
  const Install in = random_install(rng);
  std::array<std::uint16_t, dome2v::kFaces> bits{};
  for (int k = 0; k < code_bits(kMaxChain); ++k) {
    const auto lit = observe(in, code_frame(k, kMaxChain));
    for (std::size_t face = 0; face < dome2v::kFaces; ++face)
      if (lit[face]) bits[face] = static_cast<std::uint16_t>(bits[face] | (1u << k));
  }
  for (std::size_t face = 0; face < dome2v::kFaces; ++face) {
    const auto s = decode(bits[face], kMaxChain);
    CHECK(s && slot_of(*s, kMaxChain) == in.slot_of_face[face]);
  }
}

int main() { return gaitian::test::run_all(); }
