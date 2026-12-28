'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  REFETCH_M, SAMPLE_PLACE, VIEW_RADIUS_M, MAX_TREES, compass, distance, groupBySpecies,
  inBounds, nearest, parseCentre, parseSpecies, project, smooth, snap, wikiTitles,
} from './trees'
import './trees.css'

const RADAR = 100 // half of the SVG view box
const SCALE = 88 / VIEW_RADIUS_M
const RINGS = [20, 40, 60]
const INCH_MM = 25.4

const metres = n => `${Math.round(n)} m`
const dotRadius = dbh => 2.2 + Math.min(dbh ?? 6, 48) / 12
const trunk = dbh => (dbh === null ? null : `trunk ${Math.round(dbh * INCH_MM / 10)} cm`)
const year = planted => (planted === null ? null : `planted ${planted.slice(0, 4)}`)
const facts = tree =>
  [tree.address, trunk(tree.dbh), year(tree.planted),
    tree.status === 'DPW Maintained' ? null : tree.status]
    .filter(Boolean)
    .join(' · ')

// ---- Wikipedia photo of a species ---------------------------------------------------

const summary = title =>
  fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)
    .then(res => (res.ok ? res.json() : null))
    .then(page => (page?.type === 'standard' && page.thumbnail ? page.thumbnail.source : null))
    .catch(() => null)

// The first title that has a photo.
const photoOf = ([title, ...rest]) =>
  title === undefined
    ? Promise.resolve(null)
    : summary(title).then(src => src ?? photoOf(rest))

// One request for each species in a visit.
const photos = new Map()
const photoFor = scientific =>
  photos.get(scientific) ??
  photos.set(scientific, photoOf(wikiTitles(scientific))).get(scientific)

function Photo({ scientific }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let live = true
    setSrc(null)
    if (scientific) photoFor(scientific).then(found => live && setSrc(found))
    return () => { live = false }
  }, [scientific])
  return src === null
    ? <div className="trees-photo trees-photo-empty" aria-hidden="true" />
    : <img className="trees-photo" src={src} alt="" loading="lazy" />
}

// ---- Position, heading and data ------------------------------------------------------

const GEO_ERRORS = {
  1: 'This page does not have permission to read your location. Allow it in the browser settings, then try again.',
  2: 'Your device cannot find its location at this time.',
  3: 'Your device did not find its location in time.',
}

// The position of the device, or the fixed place from the address (?lat=..&lon=..).
const usePosition = () => {
  const [state, setState] = useState({ status: 'start', position: null, fixed: false, error: null })
  const [watching, setWatching] = useState(false)

  useEffect(() => {
    const fixed = parseCentre(new URLSearchParams(window.location.search))
    if (fixed !== null) {
      setState({ status: 'ready', position: { ...fixed, accuracy: 0 }, fixed: true, error: null })
      return
    }
    if (!('geolocation' in navigator)) {
      setState(s => ({ ...s, status: 'error', error: 'This browser cannot give a location.' }))
      return
    }
    // Start immediately when the visitor gave permission on an earlier visit.
    navigator.permissions?.query({ name: 'geolocation' })
      .then(result => result.state === 'granted' && setWatching(true))
      .catch(() => {})
    setState(s => ({ ...s, status: 'idle' }))
  }, [])

  useEffect(() => {
    if (!watching) return undefined
    setState(s => ({ ...s, status: s.position ? 'ready' : 'locating', error: null }))
    const id = navigator.geolocation.watchPosition(
      ({ coords }) =>
        setState(s => ({
          status: 'ready',
          fixed: false,
          error: null,
          position: smooth(s.position, {
            lat: coords.latitude, lon: coords.longitude, accuracy: Math.max(coords.accuracy, 1),
          }),
        })),
      err => {
        setState(s => ({ ...s, status: s.position ? 'ready' : 'error', error: GEO_ERRORS[err.code] }))
        if (err.code === 1) setWatching(false)
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [watching])

  return { ...state, locate: useCallback(() => setWatching(true), []) }
}

// The compass heading of the device in degrees, or null. iOS gives it only after a tap.
const useHeading = () => {
  const [on, setOn] = useState(false)
  const [heading, setHeading] = useState(null)

  useEffect(() => {
    if (!on) return undefined
    const read = event => {
      const degrees =
        typeof event.webkitCompassHeading === 'number'
          ? event.webkitCompassHeading
          : event.absolute && typeof event.alpha === 'number'
            ? 360 - event.alpha
            : null
      if (degrees !== null) setHeading(((degrees % 360) + 360) % 360)
    }
    const name = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(name, read)
    return () => {
      window.removeEventListener(name, read)
      setHeading(null)
    }
  }, [on])

  const toggle = useCallback(() => {
    const ask = globalThis.DeviceOrientationEvent?.requestPermission
    const permission = typeof ask === 'function' ? ask.call(DeviceOrientationEvent) : Promise.resolve('granted')
    permission.then(answer => setOn(was => answer === 'granted' && !was)).catch(() => setOn(false))
  }, [])

  // Only phones and tablets have a compass.
  const available =
    typeof window !== 'undefined' &&
    'DeviceOrientationEvent' in window &&
    window.matchMedia('(pointer: coarse)').matches
  return { heading, on, toggle, available }
}

// The trees around the position. A new request goes out only after REFETCH_M of movement.
const useTrees = position => {
  const [centre, setCentre] = useState(null)
  const [state, setState] = useState({ data: null, error: null, loading: false })

  useEffect(() => {
    if (position === null) return
    setCentre(was => (was !== null && distance(was, position) < REFETCH_M ? was : snap(position)))
  }, [position])

  useEffect(() => {
    if (centre === null) return undefined
    const abort = new AbortController()
    setState(s => ({ ...s, loading: true }))
    fetch(`/api/trees?lat=${centre.lat}&lon=${centre.lon}`, { signal: abort.signal })
      .then(res => res.json().then(body => (res.ok ? body : Promise.reject(new Error(body.error)))))
      .then(data => setState({ data, error: null, loading: false }))
      .catch(err => {
        if (err.name !== 'AbortError') {
          setState(s => ({ ...s, error: err.message || 'The tree data did not load.', loading: false }))
        }
      })
    return () => abort.abort()
  }, [centre])

  return state
}

// ---- Views -----------------------------------------------------------------------------

function Radar({ trees, heading, accuracy, selected, onSelect }) {
  const top = heading ?? 0
  const place = project(top, SCALE)
  const north = project(top, 1)({ bearing: 0, distance: RADAR - 6 })
  const species = trees.find(t => t.id === selected)?.species
  return (
    <svg
      className="trees-radar"
      viewBox={`${-RADAR} ${-RADAR} ${2 * RADAR} ${2 * RADAR}`}
      role="img"
      aria-label={`Radar of ${trees.length} trees in ${VIEW_RADIUS_M} metres`}
    >
      {RINGS.map(r => (
        <g key={r}>
          <circle className="trees-ring" r={r * SCALE} />
          <text className="trees-ring-label" x={3} y={-r * SCALE + 7}>{r} m</text>
        </g>
      ))}
      {accuracy > 3 && accuracy < VIEW_RADIUS_M && (
        <circle className="trees-accuracy" r={accuracy * SCALE} />
      )}
      <text className="trees-north" x={north.x} y={north.y} dy="0.35em">N</text>
      {trees.map(tree => {
        const { x, y } = place(tree)
        const state = tree.id === selected ? 'is-selected' : tree.species === species ? 'is-kin' : ''
        return (
          <circle
            key={tree.id}
            className={`trees-dot ${state}`}
            cx={x}
            cy={y}
            r={dotRadius(tree.dbh)}
            onClick={() => onSelect(tree.id)}
          >
            <title>{`${tree.common}, ${metres(tree.distance)} ${compass(tree.bearing)}`}</title>
          </circle>
        )
      })}
      {heading === null
        ? <circle className="trees-you" r={3.2} />
        : <path className="trees-you" d="M0 -6 L4.5 5 L0 2.5 L-4.5 5 Z" />}
    </svg>
  )
}

function SpeciesCard({ group, selected, onSelect }) {
  const first = group.trees[0]
  return (
    <li className="trees-species">
      <Photo scientific={group.scientific} />
      <div className="trees-species-text">
        <div className="trees-species-name">
          {group.common}
          {group.trees.length > 1 && <span className="trees-count"> × {group.trees.length}</span>}
        </div>
        {group.scientific && group.scientific !== group.common && (
          <div className="trees-scientific">{group.scientific}</div>
        )}
        <ul className="trees-list">
          {group.trees.map(tree => (
            <li key={tree.id}>
              <button
                type="button"
                className={`trees-row ${tree.id === selected ? 'is-selected' : ''}`}
                aria-pressed={tree.id === selected}
                onClick={() => onSelect(tree.id)}
              >
                <span className="trees-where">
                  {metres(tree.distance)} {compass(tree.bearing)}
                </span>
                <span className="trees-facts">{facts(tree)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}

const sampleHref = `?lat=${SAMPLE_PLACE.lat}&lon=${SAMPLE_PLACE.lon}`

function Intro({ status, error, locate }) {
  return (
    <div className="trees-intro">
      {status === 'locating'
        ? <p>Finding your location…</p>
        : (
          <button type="button" className="trees-button" onClick={locate} disabled={status === 'start'}>
            Use my location
          </button>
        )}
      {error && <p className="trees-error" role="alert">{error}</p>}
      <p className="trees-note">
        Your location goes to this site only to find the trees. It is not stored.
        Not in San Francisco? <a href={sampleHref}>See the trees at {SAMPLE_PLACE.name}</a>.
      </p>
    </div>
  )
}

export default function Nearby() {
  const { status, position, fixed, error: locationError, locate } = usePosition()
  const compassState = useHeading()
  const { data, error: dataError, loading } = useTrees(position)
  const [selected, setSelected] = useState(null)
  const select = useCallback(id => setSelected(was => (was === id ? null : id)), [])

  const all = useMemo(
    () =>
      data && position
        ? nearest(position, data.radius)(data.trees).map(tree => ({
            ...tree,
            common: parseSpecies(tree.species).common,
          }))
        : [],
    [data, position]
  )
  const shown = useMemo(
    () => all.filter(tree => tree.distance <= VIEW_RADIUS_M).slice(0, MAX_TREES),
    [all]
  )
  const groups = useMemo(() => groupBySpecies(shown), [shown])

  if (position === null) return <Intro status={status} error={locationError} locate={locate} />

  const outside = !inBounds(position)
  return (
    <div className="trees not-prose">
      <div className="trees-bar">
        <span>
          {fixed
            ? `Fixed place: ${position.lat.toFixed(4)}°, ${position.lon.toFixed(4)}°`
            : `Your location, ±${Math.round(position.accuracy)} m`}
        </span>
        <span className="trees-bar-actions">
          {fixed && <a href="?">Use my location</a>}
          {compassState.available && (
            <button type="button" className="trees-button" aria-pressed={compassState.on} onClick={compassState.toggle}>
              {compassState.on ? 'North at the top' : 'Turn with me'}
            </button>
          )}
        </span>
      </div>

      {outside ? (
        <p className="trees-note">
          This place is not in San Francisco, and the data has only San Francisco street trees.{' '}
          <a href={sampleHref}>See the trees at {SAMPLE_PLACE.name}</a>.
        </p>
      ) : (
        <>
          <Radar
            trees={shown}
            heading={compassState.heading}
            accuracy={position.accuracy}
            selected={selected}
            onSelect={select}
          />
          {dataError && <p className="trees-error" role="alert">{dataError}</p>}
          <p className="trees-summary" aria-live="polite">
            {data === null
              ? (dataError ? '' : 'Loading the trees…')
              : shown.length > 0
                ? `${shown.length} ${shown.length === 1 ? 'tree' : 'trees'} of ${groups.length} species in ${VIEW_RADIUS_M} m.`
                : all.length > 0
                  ? `No street trees in ${VIEW_RADIUS_M} m. The nearest is ${all[0].common} ${metres(all[0].distance)} ${compass(all[0].bearing)}.`
                  : `No street trees in ${data.radius} m of this place.`}
            {loading && data !== null ? ' Updating…' : ''}
          </p>
          <ul className="trees-groups">
            {groups.map(group => (
              <SpeciesCard key={group.species} group={group} selected={selected} onSelect={select} />
            ))}
          </ul>
          {data?.asOf && (
            <p className="trees-note">Copy of the city data from {data.asOf.slice(0, 10)}.</p>
          )}
        </>
      )}
    </div>
  )
}
