import Link from 'next/link'
import { useMDXComponents } from '../../mdx-components'
import { DataTable } from '../data-table'
import { SunIcon, MoonIcon, TreeIcon, DomeIcon, PenroseIcon } from './icons'

export const metadata = {
  title: 'Apps',
  description: 'Interactive tools: live sun & moon position, nearby trees, the 盖天说 sky dome simulator and the Penrose planetarium dome.'
}

const Wrapper = useMDXComponents().wrapper

const TOYS = [
  {
    href: '/apps/sun',
    label: 'Sun',
    Icon: SunIcon,
    description: 'Live azimuth and elevation of the sun at your location.'
  },
  {
    href: '/apps/moon',
    label: 'Moon',
    Icon: MoonIcon,
    description: 'Live azimuth, elevation and phase of the moon at your location.'
  },
  {
    href: '/apps/trees',
    label: 'Trees',
    Icon: TreeIcon,
    description: 'The San Francisco street trees around you, on a live radar.'
  },
  {
    href: '/apps/gaitian',
    label: 'Sky Dome',
    Icon: DomeIcon,
    description: 'A day of sky on the 盖天说 LED dome.'
  },
  {
    href: '/apps/penrose',
    label: 'Penrose',
    Icon: PenroseIcon,
    description: 'A five-fold Penrose tiling on the inside of a geodesic dome.'
  },
]

export default function ToysPage() {
  return (
    <Wrapper metadata={{ title: 'Apps' }}>
      <DataTable>
        <tbody>
          {TOYS.map(({ href, label, Icon, description }) => (
            <tr key={href}>
              <td className="icon-cell">
                <Icon />
              </td>
              <td>
                <h2>
                  <Link href={href}>{label}</Link>
                </h2>
                <p>{description}</p>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Wrapper>
  )
}
