import { useMDXComponents } from '../../../mdx-components'
import ToyNav from '../toy-nav'
import Nearby from './nearby'

export const metadata = {
  title: 'Nearby Trees',
  description:
    'The San Francisco street trees around you: a live radar of each tree, with its species, direction and distance.'
}

const Wrapper = useMDXComponents().wrapper

export default function TreesPage() {
  return (
    <Wrapper metadata={{ title: 'Nearby Trees' }}>
      <ToyNav />
      <p>
        The street trees of San Francisco around you. Each dot on the radar is one tree, and
        the list gives its species, direction and distance. Walk, and the radar follows.
      </p>
      <Nearby />
      <p>
        Tree data from the{' '}
        <a href="https://data.sf.gov/City-Infrastructure/Street-Tree-List/tkzw-k3nq">
          San Francisco Public Works Street Tree List
        </a>
        . Photos from Wikipedia.
      </p>
    </Wrapper>
  )
}
