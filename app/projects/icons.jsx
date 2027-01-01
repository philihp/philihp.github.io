// SVG icons for the Projects page.
// Same rules as app/apps/icons.jsx: viewBox="0 0 100 100" and currentColor.

export function StarMapIcon({ className }) {
  // Solar systems, and the stargates that link them.
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" className={className} aria-hidden="true">
      <polyline points="14,70 36,42 62,56 86,26" stroke="currentColor" strokeWidth="5" fill="none" />
      <polyline points="36,42 30,14" stroke="currentColor" strokeWidth="5" fill="none" />
      <polyline points="62,56 68,86" stroke="currentColor" strokeWidth="5" fill="none" />
      <circle cx="36" cy="42" r="12" fill="currentColor" />
      <circle cx="62" cy="56" r="12" fill="currentColor" />
      <circle cx="14" cy="70" r="7" fill="currentColor" />
      <circle cx="86" cy="26" r="9" fill="currentColor" />
      <circle cx="30" cy="14" r="6" fill="currentColor" />
      <circle cx="68" cy="86" r="7" fill="currentColor" />
    </svg>
  )
}

export function RatingIcon({ className }) {
  // Two ratings as bell curves: a wide, uncertain one and a narrow, certain one.
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1="5" y1="84" x2="95" y2="84" />
        <path d="M 7 82 C 24 80 26 46 38 46 C 50 46 52 80 69 82" />
        <path d="M 46 82 C 59 80 58 14 66 14 C 74 14 73 80 86 82" />
      </g>
    </svg>
  )
}

export function MeepleIcon({ className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path
        d="M 50 8 C 40 8 34 15 34 23 C 34 28 35 31 36 34 C 24 38 6 45 6 53 C 6 59 12 61 18 61 L 31 61 C 28 71 18 81 16 88 C 15 91 17 93 20 93 L 40 93 C 44 93 46 78 50 78 C 54 78 56 93 60 93 L 80 93 C 83 93 85 91 84 88 C 82 81 72 71 69 61 L 82 61 C 88 61 94 59 94 53 C 94 45 76 38 64 34 C 65 31 66 28 66 23 C 66 15 60 8 50 8 Z"
        fill="currentColor"
      />
    </svg>
  )
}
