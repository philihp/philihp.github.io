import Link from 'next/link'
import { useMDXComponents } from '../../mdx-components'
import { DataTable } from '../data-table'
import { MeepleIcon, RatingIcon, StarMapIcon } from './icons'

export const metadata = {
  title: 'Projects',
  description:
    'Things Philihp Busby is working on: Edencom Link, OpenSkill and Kennerspiel.'
}

const Wrapper = useMDXComponents().wrapper

const PROJECTS = [
  {
    name: 'Edencom Link',
    href: 'https://edencom.link',
    Icon: StarMapIcon,
    description:
      "An MCP server, caching layer, and data warehouse for spreadsheets to interact with the EVE Swagger Interface via the 'importdata' function. Serves the static data extract to AI engines to automate manufacturing and industry.",
    links: [
      ['Connect an AI', 'https://edencom.link/mcp-server']
    ]
  },
  {
    name: 'OpenSkill',
    href: 'https://openskill.philihp.com',
    Icon: RatingIcon,
    description:
      "A bayesian ranking library for multiplayer games. It's the open source alternative to Microsoft TrueSkill, unencumbered by patents, and 20-40x faster. I wrote this during the pandemic.",
    links: [
      ['Source', 'https://github.com/philihp/openskill.js'],
      ['npm', 'https://www.npmjs.com/package/openskill'],
      ['OpenSkill vs TrueSkill', '/2020/openskill.html']
    ]
  },
  {
    name: 'Kennerspiel',
    href: 'https://kennerspiel.com',
    Icon: MeepleIcon,
    description:
      'A digital tabletop for turn-based board games. The first game is Ora et Labora by Uwe Rosenberg, for 1 to 4 players. Play it alone, with friends, or against Claude or ChatGPT.',
    links: [
      ['Source', 'https://github.com/philihp/kennerspiel'],
      ['Connect an AI', 'https://kennerspiel.com/#ai']
    ]
  }
]

function Project({ name, href, Icon, description, links }) {
  return (
    <tr>
      <td className="icon-cell">
        <Icon />
      </td>
      <td>
        <h2>
          <a href={href}>{name}</a>
        </h2>
        <p>{description}</p>
        <p>
          {links.map(([label, to], i) => (
            <span key={to}>
              {i > 0 && ' | '}
              <Link href={to}>{label}</Link>
            </span>
          ))}
        </p>
      </td>
    </tr>
  )
}

export default function ProjectsPage() {
  return (
    <Wrapper metadata={{ title: 'Projects' }}>
      <DataTable>
        <tbody>
          {PROJECTS.map(project => (
            <Project key={project.name} {...project} />
          ))}
        </tbody>
      </DataTable>
    </Wrapper>
  )
}
