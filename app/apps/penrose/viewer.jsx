'use client'

import { useEffect, useRef } from 'react'
import { mount } from './penrose'
import { MARKUP } from './markup'
import './penrose.css'

// One object for all renders: a new object makes React write the markup again, and that
// removes the work of penrose.js. A change of the address can cause a render.
const HTML = { __html: MARKUP }

// The Penrose Planetarium Dome viewer. penrose.js fills the elements that have a pd- id;
// this component only gives the markup.
export default function Viewer() {
  const ref = useRef(null)
  useEffect(() => mount(ref.current), [])
  return <div ref={ref} className="penrose not-prose" dangerouslySetInnerHTML={HTML} />
}
