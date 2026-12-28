// Checks the pure functions of the Nearby Trees app (app/apps/trees/trees.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FIELDS, SAMPLE_PLACE, bearing, boundsAround, compass, decodeSnapshot, distance,
  encodeSnapshot, groupBySpecies, inBounds, liveQuery, nearest, parseCentre, parseSpecies,
  project, smooth, snap, snapshotProblem, spatialIndex, toTree, toTrees, wikiTitles,
} from '../app/apps/trees/trees.js'

// A row as the city API gave it on 2026-12-28.
const ROW = {
  treeid: '242559', legalstatus: 'DPW Maintained', species: 'Ulmus parvifolia :: Chinese Elm',
  description: '2335 Folsom St | Tree 1', siteinfo: 'Sidewalk: Curb side : Cutout',
  mapdbh: '4', planteddate: '2005-03-01T00:00:00.000', latitude: '37.75991',
  longitude: '-122.414692',
}
const ELM = toTree(ROW)
const here = { lat: 37.76, lon: -122.415 }
const north = (point, m) => ({ ...point, lat: point.lat + m / 111195 })

test('distance and bearing agree with known directions', () => {
  assert.ok(Math.abs(distance(here, north(here, 50)) - 50) < 0.1)
  assert.ok(Math.abs(bearing(here, north(here, 50))) < 0.01)
  assert.ok(Math.abs(bearing(here, { ...here, lon: here.lon + 0.001 }) - 90) < 0.01)
  assert.deepEqual([0, 44, 90, 200, 350].map(compass), ['N', 'NE', 'E', 'S', 'N'])
})

test('a city row becomes a tree', () => {
  assert.deepEqual(ELM, {
    id: 242559, lat: 37.75991, lon: -122.414692, species: 'Ulmus parvifolia :: Chinese Elm',
    address: '2335 Folsom St', site: 'Sidewalk: Curb side : Cutout', status: 'DPW Maintained',
    dbh: 4, planted: '2005-03-01',
  })
  assert.ok(FIELDS.every(field => field in ROW))
})

test('rows without the necessary columns give no tree', () => {
  // The column names before the city changed the dataset.
  const old = { treeid: '1', qspecies: 'x', location: { latitude: '37.76' } }
  assert.equal(toTree(old), null)
  assert.equal(toTree({ ...ROW, latitude: undefined }), null)
  assert.equal(toTree({ ...ROW, latitude: '40.7', longitude: '-74' }), null)
  assert.equal(toTree(null), null)
  assert.deepEqual(toTrees([old, ROW]), [ELM])
})

test('optional columns can be empty', () => {
  const bare = toTree({ treeid: '7', latitude: '37.76', longitude: '-122.42', siteinfo: ':', mapdbh: '0' })
  assert.deepEqual(bare, {
    id: 7, lat: 37.76, lon: -122.42, species: '', address: null, site: null, status: null,
    dbh: null, planted: null,
  })
})

test('species names', () => {
  assert.deepEqual(parseSpecies('Ulmus parvifolia :: Chinese Elm'),
    { scientific: 'Ulmus parvifolia', common: 'Chinese Elm' })
  assert.deepEqual(parseSpecies('Tree(s) ::'), { scientific: null, common: 'Unknown species' })
  assert.deepEqual(parseSpecies(''), { scientific: null, common: 'Unknown species' })
  assert.deepEqual(parseSpecies('Acer rubrum ::'), { scientific: 'Acer rubrum', common: 'Acer rubrum' })
  assert.deepEqual(wikiTitles("Ficus microcarpa nitida 'Green Gem'"), ['Ficus microcarpa', 'Ficus'])
  assert.deepEqual(wikiTitles('Platanus x hispanica'), ['Platanus × hispanica', 'Platanus'])
  assert.deepEqual(wikiTitles("Arbutus 'Marina'"), ['Arbutus'])
  assert.deepEqual(wikiTitles('Eucalyptus Spp'), ['Eucalyptus'])
  assert.deepEqual(wikiTitles(null), [])
})

test('nearest gives the trees in the circle, nearest first', () => {
  const trees = [70, 10, 30].map((m, id) => ({ ...north(here, m), id, species: 's' }))
  const found = nearest(here, 50)(trees)
  assert.deepEqual(found.map(t => t.id), [1, 2])
  assert.ok(Math.abs(found[0].distance - 10) < 0.1)
  assert.equal(nearest(here, 50, 1)(trees).length, 1)
})

test('species groups keep the order of the nearest tree', () => {
  const groups = groupBySpecies([
    { id: 1, species: 'B b :: Bee' }, { id: 2, species: 'A a :: Ay' }, { id: 3, species: 'B b :: Bee' },
  ])
  assert.deepEqual(groups.map(g => [g.common, g.trees.map(t => t.id)]), [['Bee', [1, 3]], ['Ay', [2]]])
})

test('the live query asks for the box around the point', () => {
  const params = new URLSearchParams(liveQuery(here, 150))
  assert.equal(params.get('$select'), FIELDS.join(','))
  const [south, top, west, east] = params.get('$where').match(/-?\d+\.\d+/g).map(Number)
  assert.ok(south < here.lat && here.lat < top && west < here.lon && here.lon < east)
  assert.ok(Math.abs(distance(here, { lat: top, lon: here.lon }) - 150) < 1)
  assert.ok(Math.abs(distance(here, { lat: here.lat, lon: east }) - 150) < 1)
})

test('request points', () => {
  assert.deepEqual(snap({ lat: 37.759912, lon: -122.414692 }), { lat: 37.7599, lon: -122.4147 })
  assert.deepEqual(parseCentre(new URLSearchParams('lat=37.76&lon=-122.41')), { lat: 37.76, lon: -122.41 })
  assert.equal(parseCentre(new URLSearchParams('lat=abc&lon=1')), null)
  assert.equal(parseCentre(new URLSearchParams('lat=91&lon=1')), null)
  assert.equal(parseCentre(new URLSearchParams('')), null)
  assert.ok(inBounds(SAMPLE_PLACE))
  assert.ok(!inBounds({ lat: 40.7, lon: -74 }))
})

test('a GPS fix with a large error moves the position less', () => {
  const start = { lat: 0, lon: 0, accuracy: 5 }
  assert.deepEqual(smooth(null, start), start)
  const good = smooth(start, { lat: 1, lon: 1, accuracy: 5 })
  const bad = smooth(start, { lat: 1, lon: 1, accuracy: 45 })
  assert.equal(good.lat, 0.5)
  assert.equal(bad.lat, 0.1)
})

test('the radar puts the heading at the top', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
  const east = { bearing: 90, distance: 10 }
  const up = project(0, 2)(east)
  near(up.x, 20); near(up.y, 0)
  const turned = project(90, 2)(east)
  near(turned.x, 0); near(turned.y, -20)
})

test('a snapshot gives back the same trees, and the index finds them', () => {
  const other = { ...ELM, id: 9, lat: 37.79, lon: -122.4, species: '', site: null, dbh: null, planted: null }
  const snapshot = JSON.parse(JSON.stringify(encodeSnapshot([ELM, other], '2026-12-28T00:00:00.000Z')))
  const trees = decodeSnapshot(snapshot)
  assert.deepEqual(trees, [ELM, other])
  assert.equal(decodeSnapshot({ version: 1, trees: [] }), null)
  assert.equal(decodeSnapshot(null), null)
  const within = spatialIndex(trees)
  assert.deepEqual(within(boundsAround(ELM, 150)), [ELM])
  assert.deepEqual(within(boundsAround({ lat: 37.72, lon: -122.48 }, 150)), [])
})

test('the daily job refuses data that is not complete', () => {
  const many = n => Array.from({ length: n })
  assert.equal(snapshotProblem(140000, many(139000)), null)
  assert.match(snapshotProblem(140000, many(0)), /only 0 usable/)
  assert.match(snapshotProblem(200000, many(120000)), /of 200000 rows/)
})
