// Tile protocol for the 盖天说 dome controller, Rev B.
//
// Pure code: no ESP-IDF or ESPHome headers. It builds for the ESP32 and for a PC.
//
// The controller drives up to 16 chains of MBI5043 tiles. All chains share DCLK
// and LE; each chain has its own DATA line, fed from two 74AHCT595s (U1, U2).
// For every DCLK cycle the ESP32 shifts 16 bits (one per chain) into the 595s,
// latches them, then pulses DCLK. LE is held high on the DCLK cycles that make
// an MBI5043 command (data latch, global latch, configuration write).
#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace gaitian {

constexpr std::size_t kPorts = 16;     // CH0..CH15
constexpr std::size_t kChannels = 16;  // MBI5043 outputs OUT0..OUT15
constexpr std::size_t kBits = 16;      // bits per MBI5043 word

// The k-th bit shifted into the 595s (SR_DATA, MSB of U2 first) ends on this
// CH port. From the routed board: U1 is first in the 595 chain, U1 QH' feeds U2.
// After 16 shifts the first bit sits on U2 QH, the last on U1 QA.
constexpr std::array<std::uint8_t, kPorts> kShiftOrder = {
    0, 2, 4, 6, 8, 12, 14, 10,  // U2 QH, QG, QF, QE, QD, QC, QB, QA
    15, 13, 11, 9, 7, 3, 1, 5,  // U1 QH, QG, QF, QE, QD, QC, QB, QA
};

// MBI5043 commands: the number of DCLK rising edges while LE is high.
constexpr unsigned kDataLatch = 1;
constexpr unsigned kGlobalLatch = 3;
constexpr unsigned kWriteConfig = 11;
constexpr unsigned kEnableWriteConfig = 15;

// Default configuration word: current gain 100 % (bits 9..4 = 0b101011).
constexpr std::uint16_t kDefaultConfig = 0x02B0;

// One tile: 16 PWM values, index = MBI5043 output number.
using TileValues = std::array<std::uint16_t, kChannels>;

// A frame for every chain. tiles[port][i] is the i-th tile from the port
// (0 = the tile plugged into the port). Chains may have different lengths.
struct Frame {
  std::array<std::vector<TileValues>, kPorts> tiles;
};

// The longest chain sets the number of words shifted per channel.
std::size_t longest_chain(const Frame& f);

// One DCLK cycle: the data bit for every port (bit p = CH p) and the LE level.
struct Cycle {
  std::uint16_t bits;
  bool le;
  bool idle = false;  // no clocks, every line low (ends a segment, so LE falls)
};

// Number of DCLK cycles for a frame or a configuration write, for chains up to
// `length` tiles long.
constexpr std::size_t frame_cycles(std::size_t length) { return kChannels * kBits * length; }
constexpr std::size_t config_cycles(std::size_t length) { return kEnableWriteConfig + kBits * length; }

// The i-th DCLK cycle of a frame (0 <= i < frame_cycles(length)).
// Channels go out from OUT15 to OUT0; each channel shifts one word per tile,
// farthest tile first, MSB first. Each channel ends with a data latch, the
// last one (OUT0) with a global latch. Shorter chains get leading padding
// words that fall off their far end.
Cycle frame_cycle(const Frame& f, std::size_t length, std::size_t i);

// The i-th DCLK cycle of a configuration write (0 <= i < config_cycles(length)):
// an enable-write command, then one configuration word per tile position,
// with LE high on the last 11 cycles.
Cycle config_cycle(std::uint16_t config, std::size_t length, std::size_t i);

// ---- Pin-level stream -------------------------------------------------------
//
// Each byte is the state of the five tile-control lines at one I2S sample.
// The hardware layer maps these bits to GPIOs (and deals with the ESP32 I2S
// 8-bit mode byte order); this code knows only the logical lines.
enum Line : std::uint8_t {
  kSrData = 1 << 0,   // IO15
  kSrClk = 1 << 1,    // IO14
  kSrLatch = 1 << 2,  // IO1
  kDclk = 1 << 3,     // IO2
  kLe = 1 << 4,       // IO12
};

// Samples per DCLK cycle: 16 x (data, data+clock), latch high, latch low,
// DCLK high, DCLK low. An idle cycle is the same number of samples, all low.
constexpr std::size_t kSamplesPerCycle = 2 * kPorts + 4;

// Write the samples for one cycle into out[0 .. kSamplesPerCycle).
void expand_cycle(Cycle c, std::uint8_t* out);

// ---- Streaming --------------------------------------------------------------
//
// A job is a list of segments (frames and configuration writes). The encoder
// fills fixed-size DMA buffers from a job without ever holding the whole
// expanded stream: a cursor says where it is, and fill() returns the next one.
struct Segment {
  enum class Kind { kFrame, kConfig } kind;
  const Frame* frame;     // for kFrame
  std::uint16_t config;   // for kConfig
};

struct Job {
  std::vector<Segment> segments;
  std::size_t length;  // chain length used for every segment
};

struct Cursor {
  std::size_t segment = 0;  // index into job.segments
  std::size_t cycle = 0;    // DCLK cycle inside that segment
};

// Cycles a segment takes in the stream, including one idle cycle at its end:
// every segment ends with LE high, and the command only acts when LE falls.
std::size_t segment_cycles(const Job& job, const Segment& s);
bool done(const Job& job, Cursor c);

// Fill `out` with whole cycles from `at`. Returns the cursor after the last
// cycle written and the number of bytes written (a multiple of
// kSamplesPerCycle; 0 when the job is done).
struct FillResult {
  Cursor next;
  std::size_t bytes;
};
FillResult fill(const Job& job, Cursor at, std::uint8_t* out, std::size_t capacity);

}  // namespace gaitian
