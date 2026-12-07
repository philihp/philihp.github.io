import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const source = await readFile(new URL('../public/gaitian/theme.js', import.meta.url), 'utf8')
const context = {}
runInNewContext(source, context)
const { pick, hostTheme } = context.gaitianTheme

const element = names => ({ classList: { contains: name => names.includes(name) } })

test('the site toggle in the host page wins', () => {
  assert.equal(pick({ host: 'light', stored: 'dark', system: 'dark' }), 'light')
  assert.equal(pick({ host: 'dark', stored: 'light', system: 'light' }), 'dark')
})

test('the stored site theme is used when there is no host page', () => {
  assert.equal(pick({ host: null, stored: 'dark', system: 'light' }), 'dark')
  assert.equal(pick({ host: null, stored: 'light', system: 'dark' }), 'light')
})

test('"system", no value, or a bad value fall back to the system setting', () => {
  const cases = ['system', null, 'purple']
  cases.map(stored => assert.equal(pick({ host: null, stored, system: 'dark' }), 'dark'))
  cases.map(stored => assert.equal(pick({ host: null, stored, system: 'light' }), 'light'))
})

test('hostTheme reads the class that the site sets on <html>', () => {
  assert.equal(hostTheme(element(['dark'])), 'dark')
  assert.equal(hostTheme(element(['light'])), 'light')
  assert.equal(hostTheme(element([])), null)
  assert.equal(hostTheme(null), null)
})
