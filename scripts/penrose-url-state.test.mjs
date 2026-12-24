// Checks that the Penrose dome settings go to GET parameters and back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  DEFAULTS, parseSettings, formatSettings, detailOf, toHeading,
} from '../app/apps/penrose/url-state.js'

const CHANGED = {
  area: 'cap', detail: 85, layout: 'cuts', view: 'inside', color: 'sector', borders: false,
  frame: true, marks: false, cut: 'halves', radius: 6.25, section: 7, yaw: 212, pitch: 60,
}

test('no parameters give the defaults, and the defaults give no parameters', () => {
  assert.deepEqual(parseSettings(''), DEFAULTS)
  assert.equal(formatSettings(DEFAULTS), '')
})

test('each setting comes back from the address, alone and together', () => {
  assert.deepEqual(Object.keys(CHANGED), Object.keys(DEFAULTS))
  assert.deepEqual(parseSettings(formatSettings(CHANGED)), CHANGED)
  Object.entries(CHANGED).forEach(([name, value]) => {
    const one = { ...DEFAULTS, [name]: value }
    const search = formatSettings(one)
    assert.deepEqual([...new URLSearchParams(search).keys()], [name])
    assert.deepEqual(parseSettings(search), one)
  })
})

test('a value that is not valid gives the default', () => {
  const bad = '?area=x&detail=&layout=big&view=&color=red&borders=yes&frame=2&marks=&cut=penta'
    + '&radius=0&section=-1&yaw=NaN&pitch=91'
  assert.deepEqual(parseSettings(bad), DEFAULTS)
  assert.equal(formatSettings({ ...DEFAULTS, radius: NaN }), '')
})

test('other parameters stay', () => {
  assert.equal(formatSettings({ ...DEFAULTS, view: 'plan' }, '?ref=a&view=inside'), '?ref=a&view=plan')
  assert.equal(formatSettings(DEFAULTS, '?ref=a&view=inside'), '?ref=a')
})

test('each tile size has its own detail number, the same for the two areas', () => {
  const details = name => JSON.parse(fs.readFileSync(new URL(`../public/penrose/${name}`, import.meta.url)))
    .map(({ file }) => detailOf(file))
  const all = details('sizes.json')
  assert.equal(new Set(all).size, all.length)
  assert.ok(all.includes(DEFAULTS.detail))
  assert.deepEqual(details('cap_sizes.json'), all)
})

test('a heading is from 0 to 359 degrees', () => {
  assert.deepEqual([0, -Math.PI / 2, 5 * Math.PI, -0.001].map(toHeading), [0, 270, 180, 0])
})
