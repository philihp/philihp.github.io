import { DataTable } from './data-table'
import { LiveClock } from './sun/live'
import { fmt } from './sun/solar'
import GpsButton from './location-input'

export default function LocationTable({ loc, showClock = true }) {
  const { lat, lon, place, deviceLat, deviceLon, devicePlace } = loc
  return (
    <DataTable>
      <tbody>
        {!loc.usingDeviceLocation && (
          <>
            <tr>
              <th scope="row">Latitude</th>
              <td>
                {lat !== null ? `${fmt(lat, 4)}°` : <em>unavailable</em>}
              </td>
            </tr>
            <tr>
              <th scope="row">Longitude</th>
              <td>
                {lon !== null ? `${fmt(lon, 4)}°` : <em>unavailable</em>}
              </td>
            </tr>
          </>
        )}
        <tr>
          <th scope="row">Latitude (browser)</th>
          <td>
            {deviceLat !== null ? `${fmt(deviceLat, 4)}°` : <em>not shared</em>}
          </td>
        </tr>
        <tr>
          <th scope="row">Longitude (browser)</th>
          <td>
            {deviceLon !== null ? `${fmt(deviceLon, 4)}°` : <em>not shared</em>}
          </td>
        </tr>
        <tr>
          <th scope="row">Location</th>
          <td>
            {devicePlace ?? place ?? <em>unknown</em>}
          </td>
        </tr>
        <tr>
          <th scope="row">Device location</th>
          <td>
            <GpsButton />
          </td>
        </tr>
        {showClock && (
          <tr>
            <th scope="row">Time (UTC)</th>
            <td>
              <LiveClock />
            </td>
          </tr>
        )}
      </tbody>
    </DataTable>
  )
}
