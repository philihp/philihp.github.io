import { useMDXComponents } from '../../../mdx-components'
import ToyNav from '../toy-nav'
import Viewer from './viewer'

export const metadata = {
  title: 'Penrose Planetarium Dome',
  description:
    'A five-fold Penrose rhombus tiling on the inside of a 4V geodesic dome, with section borders that follow tile edges so no tile is cut.'
}

const Wrapper = useMDXComponents().wrapper

export default function PenrosePage() {
  return (
    <Wrapper metadata={{ title: 'Penrose Planetarium Dome' }}>
      <ToyNav />
      <p>
        A Penrose tiling of thick and thin rhombs on the inside of a hemisphere, divided into
        the triangles of a 4V geodesic dome. The flat tiling goes onto the sphere by a
        conformal map, so every tile keeps its true shape. Each section border follows tile
        edges, and the whole design repeats every 72°. Move the tile size, switch to the top 80
        triangles, and look at the dome as a planetarium projector, from inside, or as a flat
        plan.
      </p>
      <Viewer />
    </Wrapper>
  )
}
