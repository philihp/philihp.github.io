// Browser-side loading of the tree dataset for the Nearby Trees app.
//
// The build writes the full dataset to /trees/data.json (scripts/build-trees.mjs). The
// browser downloads it one time (about 2 MB compressed) and keeps it in Cache Storage.
// After that, the app finds trees on the device, also with no connection. A small
// request for /trees/meta.json tells the browser when the site has a newer version.

import { decodeSnapshot, spatialIndex } from './trees'

const CACHE_NAME = 'trees-dataset'
const META_URL = '/trees/meta.json'
const dataUrl = version => `/trees/data.json?v=${version}`

const okJson = res => (res?.ok ? res.json() : Promise.reject(new Error(`HTTP ${res?.status}`)))

// Cache Storage is not available in some private windows. Then each visit downloads.
const openCache = () =>
  'caches' in globalThis ? caches.open(CACHE_NAME).catch(() => null) : Promise.resolve(null)

// The newest copy in the cache: the copy to use when the site does not answer.
const storedCopy = async cache => {
  const keys = cache === null ? [] : await cache.keys()
  return keys.length === 0 ? null : cache.match(keys[keys.length - 1])
}

const download = async (cache, url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  if (cache !== null) {
    const old = await cache.keys()
    await cache.put(url, res.clone()).catch(() => {})
    await Promise.all(old.filter(key => key.url !== new URL(url, location.href).href).map(key => cache.delete(key)))
  }
  return res
}

// -> { asOf, count, within }, where `within(bounds)` gives the trees near a box.
export const loadDataset = async () => {
  const cache = await openCache()
  const meta = await fetch(META_URL, { cache: 'no-cache' }).then(okJson).catch(() => null)
  const res =
    meta === null
      ? await storedCopy(cache)
      : (await cache?.match(dataUrl(meta.version))) ?? (await download(cache, dataUrl(meta.version)))
  if (!res) throw new Error('The tree data did not load. Connect to the internet and try again.')
  const body = await res.json()
  const trees = decodeSnapshot(body)
  if (trees === null) throw new Error('The tree data has a format that this page cannot read. Load the page again.')
  return { asOf: body.fetchedAt, count: trees.length, within: spatialIndex(trees) }
}
