# 盖天说 dome controller firmware

Firmware for the 盖天说 dome controller, Rev B (WT32-ETH01). The controller drives a 2V geodesic dome of 40 MBI5043 tiles and shows the same Sonoran sky that the saguaro terrarium follows in Home Assistant.

The design is in the doc "盖天说 Dome Controller Firmware Design".

## Layout

| Path | Contents |
| --- | --- |
| `dome-controller.yaml` | The ESPHome configuration for the controller |
| `components/gaitian_dome/` | The ESPHome external component. Files that start with `esphome_` are the ESPHome glue. The other files are the pure core, which has no ESP-IDF or ESPHome headers. |
| `test/` | Host tests, including a pin-level simulator of the 595s and the MBI5043 chains |
| `tools/dome2v.py` | Makes `dome2v.hpp`: the 40 dome faces and the default tile map |
| `tools/sky_preview.py` | Draws golden images of the sky model |

## The pure core

| File | Does |
| --- | --- |
| `tile_protocol` | Turns a frame or a configuration write into DCLK cycles, then into a stream of line states for SR_DATA, SR_CLK, SR_LATCH, DCLK and LE |
| `sun` | Calculates the saguaro's sun, with the same formula as `packages/saguaro.yaml`: latitude 29.1° N, noon at `sensor.study_daily_heat_peak` |
| `dome2v.hpp` | Holds the face directions and the default map: 5 chains of 8 tiles on CH0 to CH4, each chain starting at the rim |
| `sky` | Gives the light for each tile: all tiles at midday, a gradient at sunset, a twilight glow, and the green flash |
| `mixer` | Turns a target colour into LED group levels with the least current; caps green and blue at 70 % |
| `dome_frame` | Joins the parts above: sun → sky → mix → 16-bit PWM values, with a current budget for the whole dome |

## Build and test on a PC

```
cmake -S . -B build && cmake --build build && ctest --test-dir build
python3 tools/sky_preview.py sky.png 172
```

## Install on the controller

1. Copy `dome-controller.yaml` and the `components/` folder into Home Assistant's `esphome/` folder.
2. Flash the first build over USB-serial, with the module off the board. UART0's pins are used for SR_LATCH and fan 2, so the controller has no serial console.
3. After that, use OTA updates. The logs come over the network.

## Things to measure at bring-up

- The five tile lines on a scope. Look for ringing on SR_CLK, which runs about 190 mm with no termination.
- The tile GCLK frequency. The RC oscillator is 2.2 kΩ and 100 pF, so expect about 5 MHz.
- The LED group chromaticity and lumens for one lit tile. Put these into `kGroupTable` in `color.hpp`.
- The Ethernet error counters. If they climb, remove R40. FLASH then stops working, but OTA still works.
