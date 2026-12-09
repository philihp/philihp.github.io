// Checks the dome's power supply groups (public/gaitian/power.mjs): each supply has its
// own budget, and one supply gives the same sky as the firmware core's own budget.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadSkydome } from 'skydome'
import {
  SUPPLY_GROUPS, SUPPLY_COUNTS, controllerOf, supplyOfTiles, snapSupplies, sampleSupplies,
} from '../public/gaitian/power.mjs'

const read = path => fs.readFileSync(new URL(path, import.meta.url))
const tilesOf = v => JSON.parse(read(`../public/gaitian/faces-v${v}.json`)).tiles
const wasm = fs.readFileSync(new URL(import.meta.resolve('skydome/skydome.wasm')))
const SOLSTICE = 172
const NOON = 12 * 60
const LATE = 17 * 60
const settings = { kappa: 1, gamma: 2.5, budgetMilliamps: 2000 }
const model = async faces => {
  const g = await loadSkydome(wasm)
  g.setFaces(faces)
  return g
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol

test('the supply counts are 1, 2, 3 and 5, and every controller is on one supply', () => {
  assert.deepEqual(SUPPLY_COUNTS, [1, 2, 3, 5])
  SUPPLY_COUNTS.forEach(n => {
    assert.equal(SUPPLY_GROUPS[n].length, n)
    assert.deepEqual(SUPPLY_GROUPS[n].flat().sort(), [0, 1, 2, 3, 4])
  })
})

test('a shared pair of controllers is never side by side', () => {
  const pairs = SUPPLY_COUNTS.flatMap(n => SUPPLY_GROUPS[n]).filter(g => g.length === 2)
  pairs.forEach(([a, b]) => assert.ok(![1, 4].includes((b - a + 5) % 5), `${a} and ${b} are neighbours`))
})

test('every dome has the same number of tiles on each controller', () => {
  ;[1, 2, 3, 4, 5, 6].map(tilesOf).forEach(tiles => {
    const counts = tiles.map(controllerOf).reduce((acc, k) => acc.map((x, j) => (j === k ? x + 1 : x)), [0, 0, 0, 0, 0])
    assert.ok(counts.every(x => x === tiles.length / 5), String(counts))
  })
})

test('the supply slider skips 4 in the direction it moves', () => {
  assert.equal(snapSupplies(4, 3), 5)
  assert.equal(snapSupplies(4, 5), 3)
  assert.equal(snapSupplies(2, 1), 2)
  assert.equal(snapSupplies(5, 3), 5)
})

test('one supply gives the same sky as the core with the same budget', async () => {
  const faces = tilesOf(2)
  const g = await model(faces)
  const sample = sampleSupplies(g, faces, 1, settings)
  ;[NOON, LATE, 19 * 60].forEach(at => {
    const ours = sample(SOLSTICE, at)
    g.setSettings(settings)
    const core = g.sample(SOLSTICE, at)
    assert.ok(near(ours.mA, core.mA), `mA at ${at}`)
    assert.ok(near(ours.lm, core.lm), `lm at ${at}`)
    assert.equal(ours.lit, core.lit)
    ours.levels.forEach((x, j) => assert.ok(near(x, core.levels[j]), `level ${j} at ${at}`))
    ours.mean.forEach((x, k) => assert.ok(near(x, core.mean[k])))
    ours.peak.forEach((x, k) => assert.ok(near(x, core.peak[k])))
    ours.disc.forEach((x, k) => assert.ok(near(x, core.disc[k])))
  })
})

test('no supply goes over its budget, and more supplies give more light at noon', async () => {
  const faces = tilesOf(2)
  const g = await model(faces)
  const noon = SUPPLY_COUNTS.map(n => sampleSupplies(g, faces, n, settings)(SOLSTICE, NOON))
  noon.forEach(s => s.supplies.forEach(x => assert.ok(x.mA <= settings.budgetMilliamps + 1e-6)))
  noon.slice(1).forEach((s, k) => assert.ok(s.lm > noon[k].lm))
})

test('with 5 supplies, a supply under budget is not dimmed by the others', async () => {
  const faces = tilesOf(2)
  const g = await model(faces)
  const s = sampleSupplies(g, faces, 5, settings)(SOLSTICE, LATE)
  g.setSettings({ ...settings, budgetMilliamps: 1e9 })
  const free = g.sample(SOLSTICE, LATE)
  const own = supplyOfTiles(faces, 5)
  const dim = s.supplies.map(x => x.factor < 1)
  assert.ok(dim.some(Boolean) && !dim.every(Boolean), 'some supplies are dimmed late in the day, some are not')
  faces.forEach((_, f) => {
    if (!dim[own[f]]) assert.ok(near(s.levels[f * 7], free.levels[f * 7]), `tile ${f} keeps its light`)
  })
})
