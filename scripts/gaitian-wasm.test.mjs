// Checks the sky dome simulator's WebAssembly core (public/gaitian/gaitian.wasm), which
// is the dome controller firmware's own core compiled for the browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadGaitian } from '../public/gaitian/gaitian.mjs'

const read = path => fs.readFileSync(new URL(path, import.meta.url))
const faces = JSON.parse(read('../public/gaitian/faces-v2.json')).tiles
const model = async settings => {
  const g = await loadGaitian(read('../public/gaitian/gaitian.wasm'))
  g.setFaces(faces)
  g.setSettings(settings)
  return g
}
const SOLSTICE = 172
const minutes = hours => hours * 60

test('a 2V dome has 40 tiles and a full white near 108 lm', async () => {
  const g = await model({})
  assert.equal(faces.length, 40)
  assert.ok(Math.abs(g.fullLumens() - 108.46) < 0.05)
})

test('every tile is full at summer noon, whatever the gamma', async () => {
  for (const gamma of [1, 2.5]) {
    const s = (await model({ gamma })).sample(SOLSTICE, minutes(12))
    assert.equal(s.lit, 40)
    assert.ok(s.lm > 0.99 * 40 * 108.46)
  }
})

test('kappa moves light toward the sun but keeps the total', async () => {
  const at = minutes(17.25)
  const plain = (await model({ kappa: 0 })).sample(SOLSTICE, at)
  const sharp = (await model({ kappa: 1 })).sample(SOLSTICE, at)
  assert.ok(sharp.lit < plain.lit)
  assert.ok(Math.abs(sharp.lm - plain.lm) < 0.01 * plain.lm)
})

test('the dome is dark at midnight', async () => {
  const s = (await model({})).sample(SOLSTICE, 0)
  assert.equal(s.lit, 0)
  assert.equal(s.lm, 0)
})

test('the power supply limit caps the dome current and dims the light with it', async () => {
  const noon = minutes(12)
  const full = (await model({ budgetMilliamps: 20000 })).sample(SOLSTICE, noon)
  const capped = (await model({ budgetMilliamps: 5000 })).sample(SOLSTICE, noon)
  assert.ok(full.mA < 20000)
  assert.ok(capped.mA <= 5000)
  assert.ok(capped.lm < full.lm)
})
