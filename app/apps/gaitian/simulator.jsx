'use client'

import { useEffect, useRef } from 'react'
import { mount } from './sky'
import './simulator.css'

// The 盖天说 sky day simulator, drawn in the page with the site's layout and theme.
// sky.js fills the elements that have a gt- id; this component only gives the markup.
export default function Simulator() {
  const ref = useRef(null)
  useEffect(() => mount(ref.current), [])

  return (
    <div ref={ref} className="gaitian not-prose">
      <div className="gt-controls">
        <div className="gt-buttons" id="gt-days" role="group" aria-label="Day of the year" />
        <label className="gt-field">
          Dome
          <input id="gt-v" type="range" min="1" max="6" step="1" defaultValue="2" aria-label="Dome frequency" />
          <b id="gt-vname">2V</b>
        </label>
        <label
          className="gt-field"
          title="κ (kappa): how tightly the dome's light gathers around the sun. 0 = the plain sky gradient; 1 = tiles near the sun at 100 %, the rest dark. The total light stays the same."
        >
          Sun focus κ
          <input id="gt-focus" type="range" min="0" max="1" step="0.1" defaultValue="1" aria-label="Sun focus kappa" />
          <b id="gt-kname">1.0</b>
        </label>
        <label
          className="gt-field"
          title="γ (gamma): sky level to light. 1 = the sky model's level is light; 2.5 = perceptual, darker in the morning and evening ramps. Full power stays full."
        >
          Gamma γ
          <input id="gt-gamma" type="range" min="1" max="3" step="0.1" defaultValue="2.5" aria-label="Perceptual gamma" />
          <b id="gt-gname">2.5</b>
        </label>
        <label
          className="gt-field"
          title="The most current one power supply can give. When the controllers on a supply want more, the firmware dims every LED on that supply by the same factor to stay under it. A 2V dome at full white needs about 12.2 A."
        >
          Power supply max (each)
          <input id="gt-psu" type="range" min="1" max="120" step="1" defaultValue="20" aria-label="Maximum current of each power supply in amperes" />
          <b id="gt-psuname">20 A</b>
        </label>
        <label
          className="gt-field"
          title="How many power supplies feed the dome's 5 controllers. Each supply has the maximum above. With 5, each controller has its own. With 3, two pairs of controllers on opposite sides of the sky share a supply, so a pair is dimmed only when the sun lights both sides, near midday. With 2, one supply feeds 3 controllers and one feeds 2. With 1, one supply feeds the whole dome. 4 is not an option."
        >
          Power supplies
          <input
            id="gt-supplies-n"
            type="range"
            min="1"
            max="5"
            step="1"
            defaultValue="1"
            list="gt-supply-stops"
            aria-label="Number of power supplies: 1, 2, 3 or 5"
          />
          <datalist id="gt-supply-stops">
            {[1, 2, 3, 5].map(n => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <b id="gt-suppliesname">1</b>
        </label>
        <label className="gt-field">
          <input id="gt-pies" type="checkbox" className="gt-check" /> LED pies (PWM per LED type on every
          tile)
        </label>
      </div>

      <div className="gt-main">
        <div>
          <div className="gt-dome" id="gt-dome" aria-label="Dome seen from below" />
          <p className="gt-note" id="gt-pielegend" hidden />
        </div>
        <div className="gt-read">
          <div className="gt-meter" aria-hidden="true">
            <i id="gt-meter" />
          </div>
          <div>
            <div className="gt-big" id="gt-sunpct">0%</div>
            <div className="gt-cap">
              intended sun brightness
              <br />
              (100% = full power, from 30° sun elevation)
            </div>
            <dl>
              <dt>Model time</dt>
              <dd id="gt-clock">00:00</dd>
              <dt>Sun elevation</dt>
              <dd id="gt-el" />
              <dt>Sun azimuth</dt>
              <dd id="gt-az" />
              <dt>Tiles lit</dt>
              <dd id="gt-lit" />
              <dt>Dome light</dt>
              <dd id="gt-lm" />
              <dt>Dome current</dt>
              <dd id="gt-ma" />
              <dt>Supplies</dt>
              <dd id="gt-supplies" />
              <dt>Tiles</dt>
              <dd id="gt-tiles" />
              <dt>Chains</dt>
              <dd id="gt-chains" />
              <dt>Frame time</dt>
              <dd id="gt-ftime" />
            </dl>
          </div>
        </div>
      </div>

      <div className="gt-time">
        <div className="gt-slide">
          <button id="gt-play" type="button" aria-label="Play the day">
            Play
          </button>
          <input id="gt-t" type="range" min="0" max="287" defaultValue="144" step="1" aria-label="Time of day" />
        </div>
        <div className="gt-jumps">
          {[
            ['rise', 'Sunrise'],
            ['noon', 'Noon'],
            ['set', 'Sunset'],
            ['dusk', 'End of twilight']
          ].map(([jump, label]) => (
            <button key={jump} type="button" data-jump={jump}>
              {label}
            </button>
          ))}
          <span className="gt-buttons" role="group" aria-label="Chart range" id="gt-ranges" />
        </div>
        <p className="gt-note">
          Model time: 12:00 is local solar noon at 29.1° N. LED colours are datasheet estimates until a
          tile is measured. Every moment is computed in your browser by the dome controller&apos;s own
          firmware core, compiled to WebAssembly.
        </p>
      </div>

      <div className="gt-charts">
        <h3>LED channels across the day</h3>
        <p className="gt-note">
          100% is full blast: the brightest near-5000 K white a tile can make (the white may move by up to
          0.004 duv for more light). The dome is at 100% whenever the sun is 30° or higher. Filled: average
          PWM of this kind of LED over all tiles. Line: the single brightest LED of this kind anywhere on
          the dome at that moment. On the sun&apos;s tile the five cool LEDs are driven one by one (the LEDs
          nearest the sun take more, for a sun disc), shown in their own row; every other kind shares one
          value per tile. The dot marks when that LED kind is at its brightest for the day. Green and blue
          stop at 70% (heat cap).
        </p>
        <div id="gt-strips" />
      </div>
    </div>
  )
}
