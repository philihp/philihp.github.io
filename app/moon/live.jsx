'use client'

import { DataTable } from '../data-table'
import { useNow } from '../sun/live'
import { compass, fmt } from '../sun/solar'
import { moonPosition } from './moon'

export function LiveMoon({ lat, lon }) {
  const now = useNow()

  if (lat === null || lon === null) {
    return (
      <p>
        No location available. On Vercel this comes from the{' '}
        <code>x-vercel-ip-latitude</code> / <code>x-vercel-ip-longitude</code>{' '}
        headers; locally, set the <code>LATITUDE</code> and{' '}
        <code>LONGITUDE</code> environment variables.
      </p>
    )
  }

  const moon = moonPosition(now, lat, lon)
  return (
    <DataTable>
      <tbody>
        <tr>
          <th scope="row">Phase</th>
          <td>
            {moon.phase} ({fmt(moon.illumination, 1)}% illuminated)
          </td>
        </tr>
        <tr>
          <th scope="row">Azimuth (angle in the sky)</th>
          <td>
            {fmt(moon.azimuth)}° ({compass(moon.azimuth)})
          </td>
        </tr>
        <tr>
          <th scope="row">Elevation / inclination above horizon</th>
          <td>
            {fmt(moon.elevation)}°{' '}
            {moon.elevation < 0 && <em>(below the horizon)</em>}
          </td>
        </tr>
        <tr>
          <th scope="row">Distance</th>
          <td>{fmt(moon.distanceKm, 0)} km</td>
        </tr>
      </tbody>
    </DataTable>
  )
}
