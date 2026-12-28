// GET /api/trees?lat=..&lon=.. -> the street trees around a point in San Francisco.
// The browser part of /apps/trees calls it.

import { treesNear } from '../../apps/trees/source.js'
import { inBounds, parseCentre, snap } from '../../apps/trees/trees.js'

export const runtime = 'nodejs'

const CACHE = 'public, s-maxage=3600, stale-while-revalidate=86400'

export async function GET(request) {
  const point = parseCentre(new URL(request.url).searchParams)
  if (point === null) {
    return Response.json({ error: 'Give "lat" and "lon" as numbers.' }, { status: 400 })
  }
  const centre = snap(point)
  if (!inBounds(centre)) {
    return Response.json(
      { source: 'none', asOf: null, centre, radius: 0, trees: [], outside: true },
      { headers: { 'Cache-Control': CACHE } }
    )
  }
  try {
    return Response.json(await treesNear(centre), { headers: { 'Cache-Control': CACHE } })
  } catch (err) {
    return Response.json({ error: err.message }, { status: 502 })
  }
}
