// Pure functions for the Nearby Trees app. No I/O: the server modules and the browser
// component both use them, and scripts/trees.test.mjs tests them.

const RAD = Math.PI / 180
const EARTH_M = 6371000
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const SEPARATOR = ' :: '

// San Francisco, with a small margin. The dataset has no trees outside this box.
export const SF_BOUNDS = { south: 37.7, north: 37.84, west: -122.52, east: -122.35 }

// A place that always has trees, for visitors who are not in San Francisco.
export const SAMPLE_PLACE = { lat: 37.7599, lon: -122.4148, name: 'Folsom St and 19th St' }

// The columns that the app reads from the city dataset (tkzw-k3nq, schema of 2026).
export const FIELDS = [
  'treeid', 'species', 'description', 'siteinfo', 'legalstatus', 'mapdbh', 'planteddate',
  'latitude', 'longitude',
]

export const FETCH_RADIUS_M = 150
export const VIEW_RADIUS_M = 60
export const REFETCH_M = 40
export const MAX_TREES = 60

const round = digits => n => Number(n.toFixed(digits))
const finite = raw => {
  const n = raw === null || raw === undefined || raw === '' ? NaN : Number(raw)
  return Number.isFinite(n) ? n : null
}
const text = raw => (typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null)

export const inBounds = ({ lat, lon }) =>
  lat >= SF_BOUNDS.south && lat <= SF_BOUNDS.north &&
  lon >= SF_BOUNDS.west && lon <= SF_BOUNDS.east

// Great-circle distance in metres.
export const distance = (a, b) => {
  const dLat = (b.lat - a.lat) * RAD
  const dLon = (b.lon - a.lon) * RAD
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2
  return EARTH_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

// Forward bearing in degrees from a to b: 0 = north, clockwise.
export const bearing = (a, b) => {
  const dLon = (b.lon - a.lon) * RAD
  const x = Math.cos(b.lat * RAD) * Math.sin(dLon)
  const y =
    Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
    Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLon)
  return (Math.atan2(x, y) / RAD + 360) % 360
}

export const compass = degrees => POINTS[Math.round(degrees / 45) % 8]

// The box that contains the circle of `metres` around `centre`.
export const boundsAround = (centre, metres) => {
  const dLat = metres / EARTH_M / RAD
  const dLon = dLat / Math.cos(centre.lat * RAD)
  return {
    south: centre.lat - dLat, north: centre.lat + dLat,
    west: centre.lon - dLon, east: centre.lon + dLon,
  }
}

// "Ulmus parvifolia :: Chinese Elm" -> { scientific, common }. The dataset uses
// "Tree(s) ::" for a tree of unknown species.
export const parseSpecies = raw => {
  const [left = '', ...rest] = (raw ?? '').split(SEPARATOR)
  const scientific = left.replace(/::\s*$/, '').trim()
  const common = rest.join(SEPARATOR).trim()
  const unknown = scientific === '' || /^tree\(s\)$/i.test(scientific)
  return {
    scientific: unknown ? null : scientific,
    common: common !== '' ? common : unknown ? 'Unknown species' : scientific,
  }
}

// Wikipedia page titles to try for a scientific name, most specific first:
// "Ficus microcarpa nitida 'Green Gem'" -> ['Ficus microcarpa', 'Ficus'].
export const wikiTitles = scientific => {
  const words = (scientific ?? '').replace(/'.*$/, '').trim().split(/\s+/).filter(Boolean)
  const hybrid = words[1] === 'x' || words[1] === '×'
  const binomial = hybrid ? [words[0], '×', words[2]] : words.slice(0, 2)
  const full = binomial.every(Boolean) && binomial.length >= 2 ? [binomial.join(' ')] : []
  return [...full, ...words.slice(0, 1)].filter(title => !/\bspp?\.?$/i.test(title))
}

// One row of the city dataset -> one tree, or null when the row is not usable.
// This is the only place that knows the column names of the city.
export const toTree = row => {
  const id = finite(row?.treeid)
  const lat = finite(row?.latitude)
  const lon = finite(row?.longitude)
  if (id === null || lat === null || lon === null || !inBounds({ lat, lon })) return null
  const dbh = finite(row.mapdbh)
  const planted = text(row.planteddate)?.slice(0, 10) ?? null
  return {
    id,
    lat,
    lon,
    species: text(row.species) ?? '',
    address: text(row.description)?.split(' | ')[0] ?? null,
    site: text(row.siteinfo)?.replace(/^[\s:]+$/, '') || null,
    status: text(row.legalstatus),
    dbh: dbh !== null && dbh > 0 ? dbh : null,
    planted: planted !== null && /^\d{4}-\d{2}-\d{2}$/.test(planted) ? planted : null,
  }
}

export const toTrees = rows => rows.map(toTree).filter(Boolean)

// The query string of the live request to the city for the trees around a point.
export const liveQuery = (centre, metres) => {
  const b = boundsAround(centre, metres)
  const six = round(6)
  return new URLSearchParams({
    $select: FIELDS.join(','),
    $where:
      `latitude between ${six(b.south)} and ${six(b.north)} ` +
      `and longitude between ${six(b.west)} and ${six(b.east)}`,
    $limit: '5000',
  }).toString()
}

// The trees in the circle, nearest first, each with its distance and bearing.
export const nearest = (centre, radius, limit = Infinity) => trees =>
  trees
    .map(tree => ({ ...tree, distance: distance(centre, tree), bearing: bearing(centre, tree) }))
    .filter(tree => tree.distance <= radius)
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, limit)

// Trees (nearest first) -> species groups, in the order of the nearest tree of each.
export const groupBySpecies = trees =>
  [...Map.groupBy(trees, tree => tree.species)].map(([species, members]) => ({
    species,
    ...parseSpecies(species),
    trees: members,
  }))

// The request centre is a grid point (4 decimals, about 10 m), so that requests from
// almost the same place use the same cache entry.
export const snap = ({ lat, lon }) => ({ lat: round(4)(lat), lon: round(4)(lon) })

// "lat" and "lon" parameters -> a point, or null.
export const parseCentre = params => {
  const lat = finite(params.get('lat'))
  const lon = finite(params.get('lon'))
  return lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    ? { lat, lon }
    : null
}

// A new GPS fix moves the shown position. A fix with a large error moves it less.
export const smooth = (previous, fix) => {
  if (previous === null) return fix
  const weight = previous.accuracy / (previous.accuracy + fix.accuracy)
  const mix = (a, b) => a + (b - a) * weight
  return {
    lat: mix(previous.lat, fix.lat),
    lon: mix(previous.lon, fix.lon),
    accuracy: Math.max(mix(previous.accuracy, fix.accuracy) * 0.9, Math.min(fix.accuracy, 5)),
  }
}

// A tree -> its point on the radar. `heading` is the direction at the top of the radar,
// `scale` is radar units for each metre. +x is right, +y is down.
export const project = (heading, scale) => tree => {
  const angle = (tree.bearing - heading) * RAD
  return {
    x: Math.sin(angle) * tree.distance * scale,
    y: -Math.cos(angle) * tree.distance * scale,
  }
}

// ---- Snapshot: the full dataset in a small form, for storage -----------------------

const CELL = 0.002 // degrees: about 220 m of latitude
const cell = n => Math.floor(n / CELL)
const cellKey = (latCell, lonCell) => `${latCell}:${lonCell}`
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

const dictionary = values => [...new Set(values)]
const indexOf = list => {
  const index = new Map(list.map((value, i) => [value, i]))
  return value => index.get(value)
}

export const SNAPSHOT_VERSION = 2

export const encodeSnapshot = (trees, fetchedAt) => {
  const species = dictionary(trees.map(t => t.species))
  const sites = dictionary(trees.map(t => t.site))
  const statuses = dictionary(trees.map(t => t.status))
  const [sp, si, st] = [species, sites, statuses].map(indexOf)
  return {
    version: SNAPSHOT_VERSION,
    fetchedAt,
    species,
    sites,
    statuses,
    trees: trees.map(t => [
      t.id, Math.round(t.lat * 1e6), Math.round(t.lon * 1e6),
      sp(t.species), si(t.site), st(t.status), t.dbh, t.address, t.planted,
    ]),
  }
}

export const decodeSnapshot = snapshot =>
  snapshot?.version === SNAPSHOT_VERSION && Array.isArray(snapshot.trees)
    ? snapshot.trees.map(([id, lat, lon, sp, si, st, dbh, address, planted]) => ({
        id,
        lat: lat / 1e6,
        lon: lon / 1e6,
        species: snapshot.species[sp],
        address,
        site: snapshot.sites[si],
        status: snapshot.statuses[st],
        dbh,
        planted,
      }))
    : null

// All trees -> a function that gives the trees in the cells that touch a box.
export const spatialIndex = trees => {
  const cells = Map.groupBy(trees, t => cellKey(cell(t.lat), cell(t.lon)))
  return bounds =>
    range(cell(bounds.south), cell(bounds.north)).flatMap(latCell =>
      range(cell(bounds.west), cell(bounds.east)).flatMap(
        lonCell => cells.get(cellKey(latCell, lonCell)) ?? []
      )
    )
}

// The daily job replaces the stored snapshot only when the new data looks complete.
// A change of the column names at the city gives rows that toTree refuses.
export const MIN_SNAPSHOT_TREES = 100000
export const MIN_USABLE_SHARE = 0.9

export const snapshotProblem = (rowCount, trees) =>
  trees.length < MIN_SNAPSHOT_TREES
    ? `only ${trees.length} usable trees, expected at least ${MIN_SNAPSHOT_TREES}`
    : trees.length < rowCount * MIN_USABLE_SHARE
      ? `only ${trees.length} of ${rowCount} rows are usable`
      : null
