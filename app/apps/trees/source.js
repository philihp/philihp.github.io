// Server-side data access for the Nearby Trees app.
//
// Two sources, in this order:
// 1. The snapshot: a copy of the full city dataset in Vercel Blob, which the daily job
//    /api/cron/sf-trees writes. A change at the city cannot break it.
// 2. The live city API, when there is no snapshot (no Blob store, or before the first job).

import { head } from '@vercel/blob'
import {
  FETCH_RADIUS_M, MAX_TREES, boundsAround, decodeSnapshot, liveQuery, nearest, spatialIndex,
  toTrees,
} from './trees.js'

export const DATASET = 'tkzw-k3nq' // SF Public Works, Street Tree List
export const SOURCE = `https://data.sf.gov/resource/${DATASET}.json`
export const SNAPSHOT_PATH = 'sf-trees/v2.json'

const SNAPSHOT_TTL_MS = 6 * 60 * 60 * 1000

export const cityHeaders = () => ({
  Accept: 'application/json',
  // An optional app token removes the rate limit for anonymous clients.
  ...(process.env.SF_APP_TOKEN ? { 'X-App-Token': process.env.SF_APP_TOKEN } : {}),
})

// The only mutable value: the snapshot of this server instance, with its load time.
let memo = { at: 0, value: null }

const fetchSnapshot = async () => {
  const meta = await head(SNAPSHOT_PATH).catch(() => null)
  if (meta === null) return null
  const res = await fetch(meta.url, { cache: 'no-store' })
  if (!res.ok) return null
  const body = await res.json()
  const trees = decodeSnapshot(body)
  return trees === null ? null : { asOf: body.fetchedAt, within: spatialIndex(trees) }
}

const loadSnapshot = async now => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null
  if (now - memo.at < SNAPSHOT_TTL_MS) return memo.value
  const value = await fetchSnapshot().catch(() => null)
  // Keep the old snapshot when a reload fails.
  memo = { at: now, value: value ?? memo.value }
  return memo.value
}

const fromLive = async centre => {
  const res = await fetch(`${SOURCE}?${liveQuery(centre, FETCH_RADIUS_M)}`, {
    headers: cityHeaders(),
    next: { revalidate: 3600 },
  })
  if (!res.ok) throw new Error(`The city data service answered ${res.status}.`)
  const rows = await res.json()
  const trees = toTrees(rows)
  if (rows.length > 0 && trees.length === 0) {
    throw new Error('The city data has a new format that this app cannot read.')
  }
  return { source: 'live', asOf: null, candidates: trees }
}

// The trees around a point, nearest first.
export const treesNear = async (centre, now = Date.now()) => {
  const snapshot = await loadSnapshot(now)
  const { source, asOf, candidates } =
    snapshot !== null
      ? {
          source: 'snapshot',
          asOf: snapshot.asOf,
          candidates: snapshot.within(boundsAround(centre, FETCH_RADIUS_M)),
        }
      : await fromLive(centre)
  return {
    source,
    asOf,
    centre,
    radius: FETCH_RADIUS_M,
    trees: nearest(centre, FETCH_RADIUS_M, MAX_TREES * 4)(candidates).map(
      ({ distance, bearing, ...tree }) => tree
    ),
  }
}
