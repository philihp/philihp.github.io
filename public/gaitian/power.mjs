// Power supplies for the dome. The dome has 5 controllers. Each controller drives one
// 72° sector of the dome (the dome has 5-fold symmetry around the zenith). One, two,
// three or five power supplies feed the controllers; each supply has its own current
// budget and is shared by the controllers in its group.
//
// The firmware core (gaitian.wasm) has one budget for the whole dome. To give each
// supply its own budget, this module asks the core for the sky with no budget, finds
// the current of each supply, and asks the core again with a smaller dome budget for
// each supply that is over its budget. The core dims every LED by the same factor, so a
// dome budget of (factor × free current) gives exactly that factor; the tiles of each
// supply then come from the run with their supply's factor.
//
// This file is served as-is to a module worker (no bundler), so it imports nothing.

// Sector centres: azimuth 0° (N), 72°, 144°, 216°, 288°.
export const CONTROLLERS = ['N', 'ENE', 'SSE', 'SSW', 'WNW']

// Controller indexes per supply. Controllers that share a supply are on opposite sides
// of the sky, so the sun lights them fully at the same time only near midday. The groups
// nest: going from 2 to 3 supplies only moves SSW to its own supply.
// Chosen with the core over three days (solstice, equinox, December) at κ = 1: of all
// the ways to make each split, these have the least current over the supply limit, or
// are within 1 % of it (2 supplies) and nest with the 3-supply split.
export const SUPPLY_GROUPS = {
  1: [[0, 1, 2, 3, 4]],
  2: [[1, 3, 4], [0, 2]],
  3: [[1, 4], [0, 2], [3]],
  5: [[0], [1], [2], [3], [4]],
}
export const SUPPLY_COUNTS = Object.keys(SUPPLY_GROUPS).map(Number)

// The nearest allowed supply count. A slider that moves onto a count that is not
// allowed (4) goes on in the direction it moved.
export const snapSupplies = (wanted, from) => {
  if (SUPPLY_GROUPS[wanted]) return wanted
  const up = SUPPLY_COUNTS.filter(n => n > wanted), down = SUPPLY_COUNTS.filter(n => n < wanted)
  return (wanted > from ? up[0] : down[down.length - 1]) ?? from
}

// LEDs per LED group on a tile: 5 cool, 1 warm, 2 ember, 1 amber, 1 red, 1 green, 1 blue.
export const LEDS_PER_GROUP = [5, 1, 2, 1, 1, 1, 1]

const UNLIMITED_MILLIAMPS = 1e9
const sum = xs => xs.reduce((a, b) => a + b, 0)
const range = n => Array.from({ length: n }, (_, k) => k)
const mod = (a, b) => ((a % b) + b) % b

// The controller of a tile, from the azimuth of its centre. Rounding keeps tiles whose
// centre is on a sector edge in the same sector on every dome.
export const controllerOf = ({ c: [az] }) => Math.floor(Math.round(mod(az + 36, 360) * 1e6) / 1e6 / 72) % 5

// Supply index per tile.
export const supplyOfTiles = (faces, count) => {
  const groups = SUPPLY_GROUPS[count]
  const supplyOfController = range(5).map(k => groups.findIndex(g => g.includes(k)))
  return faces.map(f => supplyOfController[controllerOf(f)])
}

// LED drive per tile (LED count × PWM, summed over the LED groups) for one sample.
const tileDrive = (s, n, G) =>
  range(n).map(f => sum(LEDS_PER_GROUP.slice(0, G).map((c, k) => c * s.levels[f * G + k])))

// Current per supply in mA. The core gives the dome current; it is split over the tiles
// by their LED drive (every LED takes the same current at full PWM).
export const supplyCurrents = (s, supplyOf, count, G) => {
  const drive = tileDrive(s, supplyOf.length, G)
  const total = sum(drive)
  const perDrive = total > 0 ? s.mA / total : 0
  return drive.reduce((acc, d, f) => acc.map((x, k) => (k === supplyOf[f] ? x + d * perDrive : x)), Array(count).fill(0))
}

// Dimming factor per supply: 1 when under budget.
export const supplyFactors = (currents, budget) => currents.map(I => (I > budget ? budget / I : 1))

// Luminance of a linear RGB colour; used only to share the dome lumens over the tiles.
const luma = (rgb, f) => 0.2126 * rgb[3 * f] + 0.7152 * rgb[3 * f + 1] + 0.0722 * rgb[3 * f + 2]

// One moment, with each supply under its own budget. g: a model from loadGaitian with
// faces already set. Returns the shape of g.sample, plus supplies: [{ need, mA, factor }].
export const sampleSupplies = (g, faces, count, settings) => {
  const supplyOf = supplyOfTiles(faces, count)
  const n = faces.length, G = g.groups, budget = settings.budgetMilliamps
  const at = (milliamps, day, minutes) => {
    g.setSettings({ ...settings, budgetMilliamps: milliamps })
    return g.sample(day, minutes)
  }
  return (day, minutes) => {
    const free = at(UNLIMITED_MILLIAMPS, day, minutes)
    const need = supplyCurrents(free, supplyOf, count, G)
    const factors = supplyFactors(need, budget)
    const runs = new Map([...new Set(factors)].map(x => [x, x === 1 ? free : at(x * free.mA, day, minutes)]))
    const ofTile = range(n).map(f => runs.get(factors[supplyOf[f]]))
    const levels = Float64Array.from(range(n * G), j => ofTile[Math.floor(j / G)].levels[j])
    const rgb = Float64Array.from(range(n * 3), j => ofTile[Math.floor(j / 3)].rgb[j])
    const hasSun = free.sunFace >= 0 && free.sunFace < n
    const disc = hasSun ? ofTile[free.sunFace].disc : free.disc
    const column = k => range(n).map(f => levels[f * G + k])
    const lumaTotal = new Map([...runs.values()].map(r => [r, sum(range(n).map(f => luma(r.rgb, f)))]))
    const lumens = range(n).map(f => {
      const r = ofTile[f], total = lumaTotal.get(r)
      return total > 0 ? r.lm * luma(r.rgb, f) / total : 0
    })
    return {
      ...free,
      mA: sum(need.map((I, k) => I * factors[k])),
      lm: sum(lumens),
      lit: range(n).filter(f => range(G).some(k => levels[f * G + k] > 0)).length,
      mean: range(G).map(k => sum(column(k)) / n),
      peak: range(G).map(k => Math.max(...column(k), ...(k === 0 && hasSun ? disc : []))),
      disc,
      rgb,
      levels,
      supplies: need.map((I, k) => ({ need: I, mA: I * factors[k], factor: factors[k] })),
    }
  }
}
