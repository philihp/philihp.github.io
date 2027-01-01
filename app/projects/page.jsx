import Link from 'next/link'
import { useMDXComponents } from '../../mdx-components'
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
      'A web app for EVE Online players who have too many characters. It puts their assets, industry jobs, market orders, structures and fittings in one place. It is also an MCP server, so Claude and ChatGPT can answer questions about them.',
    links: [
      ['Connect an AI', 'https://edencom.link/mcp-server']
    ]
  },
  {
    name: 'OpenSkill',
    href: 'https://openskill.philihp.com',
    Icon: RatingIcon,
    description:
      'A JavaScript library that rates the skill of players from the results of their games. It does the same job as TrueSkill, for teams of any size and games with any number of sides, but it is up to 20 times faster and free of patents.',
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
    <section className="project">
      <Icon className="project-icon" />
      <div className="project-text">
        <h2>
          <a href={href}>{name}</a>
        </h2>
        <p>{description}</p>
        <p>
          {links.map(([label, to], i) => (
            <span key={to}>
              {i > 0 && ' · '}
              <Link href={to}>{label}</Link>
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}

export default function ProjectsPage() {
  return (
    <Wrapper metadata={{ title: 'Projects' }}>
      {PROJECTS.map(project => (
        <Project key={project.name} {...project} />
      ))}
    </Wrapper>
  )
}
