// The daily job that copies the San Francisco street tree list to Vercel Blob.
// /api/trees reads this snapshot, so a change or a failure at the city does not stop
// the Nearby Trees app. vercel.json starts the job. When CRON_SECRET is set, Vercel
// sends `Authorization: Bearer <CRON_SECRET>`.

import { put } from '@vercel/blob'
import { DATASET, SNAPSHOT_PATH, SOURCE, cityHeaders } from '../../../apps/trees/source.js'
import { FIELDS, encodeSnapshot, snapshotProblem, toTrees } from '../../../apps/trees/trees.js'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const PAGE_SIZE = 50000
const MAX_PAGES = 20

const fetchPage = async page => {
  const params = new URLSearchParams({
    $select: FIELDS.join(','),
    $where: 'latitude IS NOT NULL AND longitude IS NOT NULL',
    $order: 'treeid',
    $limit: String(PAGE_SIZE),
    $offset: String(page * PAGE_SIZE),
  })
  const res = await fetch(`${SOURCE}?${params}`, { headers: cityHeaders(), cache: 'no-store' })
  if (!res.ok) throw new Error(`The city data service answered ${res.status} on page ${page}`)
  return res.json()
}

// All pages, in sequence, until a page is not full.
const fetchRows = async (page = 0, rows = []) => {
  const batch = await fetchPage(page)
  const all = [...rows, ...batch]
  return batch.length < PAGE_SIZE || page + 1 >= MAX_PAGES ? all : fetchRows(page + 1, all)
}

export async function GET(request) {
  const auth = request.headers.get('authorization')
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rows = await fetchRows()
    const trees = toTrees(rows)
    const problem = snapshotProblem(rows.length, trees)
    // Keep the last good snapshot when the new data is not complete.
    if (problem !== null) throw new Error(`Snapshot not replaced: ${problem}`)

    const blob = await put(
      SNAPSHOT_PATH,
      JSON.stringify(encodeSnapshot(trees, new Date().toISOString())),
      {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 3600,
      }
    )
    return Response.json({ ok: true, dataset: DATASET, count: trees.length, url: blob.url })
  } catch (err) {
    console.error('sf-trees:', err)
    return Response.json({ ok: false, error: String(err) }, { status: 500 })
  }
}
