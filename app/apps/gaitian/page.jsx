import { useMDXComponents } from '../../../mdx-components'
import ToyNav from '../toy-nav'
import SimulatorFrame from './frame'

export const metadata = {
  title: '盖天说 Sky Dome Simulator',
  description:
    "A day of sky on the 盖天说 LED dome: the controller firmware's sun model, sunset gradient and per-LED PWM, from sunrise to the end of twilight."
}

const Wrapper = useMDXComponents().wrapper

export default function GaitianPage() {
  return (
    <Wrapper metadata={{ title: '盖天说 Sky Dome Simulator' }}>
      <ToyNav />
      <p>
        盖天说 (gàitiān shuō, the old Chinese &ldquo;canopy heaven&rdquo; model of the sky) is a
        geodesic dome of triangular LED tiles that hangs over a saguaro cactus and plays the
        Sonoran Desert sky through the day. This simulator runs the same sun model and colour
        mixer as the dome&apos;s controller firmware. Drag the time to watch the sun cross the
        dome, and see how hard each kind of LED is driven.
      </p>
      <SimulatorFrame src="/gaitian/index.html" title="盖天说 sky day simulator" />
      <p>
        <a href="/gaitian/index.html">Open the simulator on its own page →</a>
      </p>
    </Wrapper>
  )
}
