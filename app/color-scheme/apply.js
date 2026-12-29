// The effects of a scheme selection: the stylesheet, <html data-scheme> and
// localStorage. schemes.js has the data.
import {
  DEFAULT_SCHEME,
  LINK_ID,
  STORAGE_KEY,
  schemeHref,
  schemeId
} from './schemes.js'

export const currentScheme = () =>
  schemeId(document.documentElement.dataset.scheme)

const save = id => {
  try {
    if (id === DEFAULT_SCHEME) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // Storage is off or full. The scheme then lasts until the next page load.
  }
}

const removeAll = links => links.forEach(link => link.remove())

export const applyScheme = selected => {
  const id = schemeId(selected)
  const href = schemeHref(id)
  const root = document.documentElement
  const old = [...document.querySelectorAll(`link[id="${LINK_ID}"]`)]
  save(id)

  if (!href) {
    delete root.dataset.scheme
    removeAll(old)
    return
  }

  // The old stylesheet stays until the new one is ready, so that the page does
  // not show without colors. A newer selection removes this link before that.
  const link = Object.assign(document.createElement('link'), {
    id: LINK_ID,
    rel: 'stylesheet',
    href
  })
  link.onload = () => {
    if (!link.isConnected) return
    root.dataset.scheme = id
    removeAll(old)
  }
  link.onerror = () => link.remove()
  document.head.append(link)
}

const saved = () => {
  try {
    return schemeId(localStorage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_SCHEME
  }
}

// Applies the saved scheme if the page lost it. The browser makes the 404 page
// again from <html> down, without the changes of the boot script.
export const restoreScheme = () => {
  if (saved() !== currentScheme()) applyScheme(saved())
}
