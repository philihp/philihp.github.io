// Copies the sky dome core (the skydome package: its loader and its WebAssembly) into
// public/gaitian/, where the simulator's worker loads them as plain files.
// Runs before dev, build and test, so the site always serves the version in package.json.
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FILES = ['skydome/skydome.mjs', 'skydome/skydome.wasm']
const out = new URL('../public/gaitian/', import.meta.url)
const copy = specifier => {
  const from = fileURLToPath(import.meta.resolve(specifier))
  const to = fileURLToPath(new URL(specifier.split('/').pop(), out))
  copyFileSync(from, to)
  return to
}

mkdirSync(out, { recursive: true })
FILES.map(copy).forEach(to => console.log(`copied ${to}`))
