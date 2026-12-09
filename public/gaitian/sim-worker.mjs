// Runs the dome firmware's core (gaitian.wasm) off the main thread and returns one
// whole day in the shape the page draws: samples with colours, plus PWM bytes per tile.
import { loadGaitian } from './gaitian.mjs'
import { sampleSupplies } from './power.mjs'

const GROUPS = ['cool 5000 K', 'warm 2900 K', 'ember 1800 K', 'amber', 'red', 'green', 'blue']
const model = loadGaitian(new URL('./gaitian.wasm', import.meta.url))

// Linear light (1 = full) to a display colour, with a lift so dim sunset tiles show.
const enc = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const hex = rgb => {
  const peak = Math.max(...rgb)
  if (peak <= 1e-6) return '000000'
  const shown = Math.min(peak, 1) ** 0.45
  return rgb.map(c => Math.round(Math.min(1, enc(Math.min(1, Math.max(0, c / peak)) * shown) * 0.9 + 0.08) * 255)
    .toString(16).padStart(2, '0')).join('')
}

// Jobs that arrive while a day is computing wait in the message queue. Collect them
// first and compute only the newest, so a slider drag costs at most one extra day.
let pending = null, scheduled = false
self.onmessage = ({ data: job }) => {
  pending = job
  if (!scheduled) { scheduled = true; setTimeout(run, 0) }
}

async function run() {
  scheduled = false
  const job = pending
  pending = null
  if (!job) return
  let g
  try { g = await model } catch (e) { self.postMessage({ id: job.id, error: String(e) }); return }
  g.setFaces(job.faces)
  const supplies = job.supplies ?? 1
  const sample = sampleSupplies(g, job.faces, supplies, job.settings)
  const n = job.faces.length, G = g.groups, step = job.step
  const samples = [], pwm = []
  for (let m = 0; m < 1440; m += step) {
    const s = sample(job.day, m)
    let c = ''
    for (let f = 0; f < n; f++) c += hex([s.rgb[3 * f], s.rgb[3 * f + 1], s.rgb[3 * f + 2]])
    pwm.push(String.fromCharCode(...Array.from(s.levels, v => Math.round(v * 255))))
    samples.push({ h: s.h, el: s.el, az: s.az, sun: s.sun, mA: s.mA, lit: s.lit, lm: s.lm,
                   mean: s.mean, peak: s.peak, disc: s.disc, c,
                   supplies: s.supplies.map(x => [x.mA, x.need]) })
  }
  self.postMessage({ id: job.id, key: job.key, day: { day: job.day, step, supplies, full_lm: g.fullLumens(), groups: GROUPS.slice(0, G), samples, pwm } })
}
