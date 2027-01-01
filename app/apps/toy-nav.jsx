'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TOYS = [
  { href: '/apps/sun', label: 'Sun' },
  { href: '/apps/moon', label: 'Moon' },
  { href: '/apps/trees', label: 'Trees' },
  { href: '/apps/gaitian', label: 'Sky Dome' },
  { href: '/apps/penrose', label: 'Penrose' },
]

export default function ToyNav() {
  const pathname = usePathname()
  return (
    <nav className="link-row" aria-label="Apps">
      {TOYS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? 'page' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
