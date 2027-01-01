// Checks the color schemes: the list, the CSS files and the boot script.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {
  BOOT_SCRIPT,
  DEFAULT_SCHEME,
  SCHEMES,
  STORAGE_KEY,
  schemeHref,
  schemeId
} from '../app/color-scheme/schemes.js'

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const files = SCHEMES.map(({ id }) => schemeHref(id)).filter(Boolean)

const unique = names => [...new Set(names)].sort()
const sides = css => css.split(/\.dark\)? \{/)
const defined = css => [...css.matchAll(/(--scheme-[a-z]+):/g)].map(m => m[1])
const used = css => [...css.matchAll(/var\((--scheme-[a-z]+)\)/g)].map(m => m[1])

// The boot script in a page with these saved values and this system setting.
const boot = (saved, systemDark = false) => {
  const written = []
  const classes = []
  const dataset = {}
  vm.runInNewContext(BOOT_SCRIPT, {
    localStorage: { getItem: key => saved[key] ?? null },
    matchMedia: () => ({ matches: systemDark }),
    document: {
      documentElement: { dataset, classList: { add: name => classes.push(name) } },
      write: html => written.push(html)
    }
  })
  return { scheme: dataset.scheme, dark: classes.includes('dark'), written: written.join('') }
}

test('the default is first and has no stylesheet', () => {
  assert.equal(SCHEMES[0].id, DEFAULT_SCHEME)
  assert.equal(schemeHref(DEFAULT_SCHEME), null)
})

test('an unknown scheme is the default', () => {
  assert.equal(schemeId('gone'), DEFAULT_SCHEME)
  assert.equal(schemeId(null), DEFAULT_SCHEME)
  assert.equal(schemeHref('gone'), null)
})

test('each scheme has one file, and each file has one scheme', () => {
  const onDisk = fs
    .readdirSync(new URL('../public/themes', import.meta.url))
    .map(name => `/themes/${name}`)
  assert.deepEqual(onDisk.sort(), [...files].sort())
})

test('each file sets all colors that site.css uses, in light and in dark', () => {
  const site = read('app/color-scheme/site.css')
  const own = defined(site)
  const needed = unique(used(site).filter(name => !own.includes(name)))
  files.forEach(file => {
    const [light, dark] = sides(read(`public${file}`))
    assert.deepEqual(unique(defined(light)), needed, `${file} light`)
    assert.deepEqual(unique(defined(dark)), needed, `${file} dark`)
  })
})

test('the default, in the stylesheets of the site, sets all colors too', () => {
  const site = read('app/color-scheme/site.css')
  const own = defined(site)
  const needed = unique(used(site).filter(name => !own.includes(name)))
  const [light, dark] = sides(read('app/color-scheme/browser.css')).map(defined)
  assert.deepEqual(needed.filter(name => !light.includes(name)), [])
  assert.deepEqual(unique(dark), unique(light))
})

test('the default gives way to a selected scheme in any order', () => {
  const selectors = [...read('app/color-scheme/browser.css').matchAll(/^(\S.*) \{$/gm)]
  assert.deepEqual(selectors.map(m => m[1]), [':where(:root)', ':where(.dark)'])
})

test('the boot script applies a saved scheme', () => {
  const { scheme, written } = boot({ [STORAGE_KEY]: 'nord' })
  assert.equal(scheme, 'nord')
  assert.match(written, /href="\/themes\/nord\.css"/)
})

test('the boot script finds the mode as next-themes does', () => {
  const dark = (theme, systemDark) =>
    boot({ [STORAGE_KEY]: 'nord', theme }, systemDark).dark
  assert.deepEqual(
    [dark('dark', false), dark('system', true), dark(null, true)],
    [true, true, true]
  )
  assert.deepEqual(
    [dark('light', true), dark('system', false), dark(null, false)],
    [false, false, false]
  )
})

test('the boot script ignores no value, the default and unknown values', () => {
  ;[null, DEFAULT_SCHEME, 'gone', 'constructor', '"><script>'].forEach(id =>
    assert.deepEqual(boot({ [STORAGE_KEY]: id }), {
      scheme: undefined,
      dark: false,
      written: ''
    })
  )
})
