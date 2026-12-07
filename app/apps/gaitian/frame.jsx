'use client'

import { useEffect, useRef, useState } from 'react'

// Shows the static simulator page from /gaitian/ and sizes the frame to its content,
// so the page scrolls as one page and the frame has no scroll bar of its own.
export default function SimulatorFrame({ src, title }) {
  const ref = useRef(null)
  const [height, setHeight] = useState(2200)

  useEffect(() => {
    const frame = ref.current
    if (!frame) return undefined
    let observer
    const fit = () => {
      const doc = frame.contentDocument
      if (!doc?.documentElement) return
      setHeight(doc.documentElement.scrollHeight)
      observer?.disconnect()
      observer = new ResizeObserver(() => setHeight(doc.documentElement.scrollHeight))
      observer.observe(doc.documentElement)
    }
    frame.addEventListener('load', fit)
    fit()
    return () => {
      frame.removeEventListener('load', fit)
      observer?.disconnect()
    }
  }, [])

  return (
    <iframe
      ref={ref}
      src={src}
      title={title}
      style={{ width: '100%', height, border: 0, display: 'block', borderRadius: 12 }}
    />
  )
}
