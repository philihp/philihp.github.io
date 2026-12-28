// Gets the San Francisco street tree list from the city and writes it into public/trees/,
// where the Nearby Trees app (/apps/trees) downloads it as a plain file:
//   data.json  the full dataset in a small form (encodeSnapshot)
//   meta.json  its version, date and number of trees
// Runs before build and dev. The site then needs no request to the city at run time.
//
// When the city does not answer, or its data is not complete (for example after a change
// of the column names), the script uses the last good copy from the build cache
// (.next/cache, which Vercel keeps between builds). Without a copy, the build fails.
//
//   node scripts/build-trees.mjs            get new data
//   node scripts/build-trees.mjs --if-missing   only when public/trees/ has no data (dev)
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  PAGE_SIZE, encodeSnapshot, pageQuery, snapshotProblem, toTrees,
} from '../app/apps/trees/trees.js'

const SOURCE = process.env.SF_TREES_SOURCE ?? 'https://data.sf.gov/resource/tkzw-k3nq.json'
const MAX_PAGES = 20
const FILES = ['data.json', 'meta.json']

const dir = relative => fileURLToPath(new URL(relative, import.meta.url))
const OUT = dir('../public/trees/')
const CACHE = dir('../.next/cache/sf-trees/')
const has = folder => FILES.every(file => existsSync(folder + file))
const copy = (from, to) => {
  mkdirSync(to, { recursive: true })
  FILES.forEach(file => copyFileSync(from + file, to + file))
}

const fetchPage = async page => {
  const res = await fetch(`${SOURCE}?${pageQuery(page)}`, {
    headers: {
      Accept: 'application/json',
      // An optional app token removes the rate limit for anonymous clients.
      ...(process.env.SF_APP_TOKEN ? { 'X-App-Token': process.env.SF_APP_TOKEN } : {}),
    },
    signal: AbortSignal.timeout(120000),
  })
  if (!res.ok) throw new Error(`the city data service answered ${res.status} on page ${page}`)
  return res.json()
}

// All pages, in sequence, until a page is not full.
const fetchRows = async (page = 0, rows = []) => {
  const batch = await fetchPage(page)
  const all = [...rows, ...batch]
  return batch.length < PAGE_SIZE || page + 1 >= MAX_PAGES ? all : fetchRows(page + 1, all)
}

const download = async () => {
  const rows = await fetchRows()
  const trees = toTrees(rows)
  const problem = snapshotProblem(rows.length, trees)
  if (problem !== null) throw new Error(problem)
  const fetchedAt = new Date().toISOString()
  const data = JSON.stringify(encodeSnapshot(trees, fetchedAt))
  // The version changes only when the trees change, so browsers keep their copy.
  const version = createHash('sha256')
    .update(JSON.stringify(encodeSnapshot(trees, '')))
    .digest('hex')
    .slice(0, 12)
  return { data, meta: JSON.stringify({ version, fetchedAt, count: trees.length }) }
}

const write = ({ data, meta }) => {
  mkdirSync(OUT, { recursive: true })
  writeFileSync(OUT + 'data.json', data)
  writeFileSync(OUT + 'meta.json', meta)
  copy(OUT, CACHE)
  return JSON.parse(meta)
}

const useLastGood = err => {
  if (!has(CACHE)) {
    throw new Error(`No tree data and no earlier copy: ${err.message}`, { cause: err })
  }
  copy(CACHE, OUT)
  const meta = JSON.parse(readFileSync(OUT + 'meta.json', 'utf8'))
  console.warn(`trees: ${err.message}. Using the copy of ${meta.fetchedAt} (${meta.count} trees).`)
  return meta
}

if (process.argv.includes('--if-missing') && has(OUT)) {
  console.log('trees: public/trees/ has data, no download')
} else {
  const meta = await download().then(write, useLastGood)
  console.log(`trees: ${meta.count} trees, version ${meta.version}, from ${meta.fetchedAt}`)
}
