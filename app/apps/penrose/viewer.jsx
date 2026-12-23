'use client'

import { useEffect, useRef } from 'react'
import { mount } from './penrose'
import { MARKUP } from './markup'
import './penrose.css'

// The Penrose Planetarium Dome viewer. penrose.js fills the elements that have a pd- id;
// this component only gives the markup.
export default function Viewer() {
  const ref = useRef(null)
  useEffect(() => mount(ref.current), [])
  return <div ref={ref} className="penrose not-prose" dangerouslySetInnerHTML={{ __html: MARKUP }} />
}
