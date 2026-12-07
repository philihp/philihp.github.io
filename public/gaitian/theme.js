// Follow the light or dark mode of philihp.com.
// Order of choice: the page that holds this frame (the site toggle), then the
// "theme" key that the site keeps in localStorage, then the system setting.
// This is a classic script so that it runs before the first paint.
;(() => {
  const THEMES = ['light', 'dark']

  // pick :: { host, stored, system } -> 'light' | 'dark'
  const pick = ({ host, stored, system }) =>
    host ?? (THEMES.includes(stored) ? stored : system)

  // hostTheme :: Element | null -> 'light' | 'dark' | null
  const hostTheme = el =>
    el ? THEMES.find(t => el.classList.contains(t)) ?? null : null

  globalThis.gaitianTheme = { pick, hostTheme }
  if (typeof document === 'undefined') return

  const root = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  const attempt = f => {
    try {
      return f()
    } catch {
      return null
    }
  }
  const host = attempt(() => (parent !== window ? parent.document.documentElement : null))

  const apply = () => {
    const theme = pick({
      host: hostTheme(host),
      stored: attempt(() => localStorage.getItem('theme')),
      system: media.matches ? 'dark' : 'light'
    })
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
  }

  apply()
  if (host) new MutationObserver(apply).observe(host, { attributes: true, attributeFilter: ['class'] })
  addEventListener('storage', e => e.key === 'theme' && apply())
  media.addEventListener('change', apply)
})()
