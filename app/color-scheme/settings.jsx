'use client'

import { useTheme } from 'next-themes'
import { useMounted } from 'nextra/hooks'
import { useEffect, useRef, useState } from 'react'
import { applyScheme, currentScheme, restoreScheme } from './apply.js'
import { DEFAULT_SCHEME, MODES, SCHEMES } from './schemes.js'

const Select = ({ id, label, value, options, onChange }) => (
  <p className="settings-row">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={e => onChange(e.target.value)}>
      {options.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  </p>
)

// The Settings link of the footer, and the dialog that it opens. The browser
// closes the dialog with Esc. A click on the dim area closes it too.
export function Settings() {
  const dialog = useRef(null)
  const mounted = useMounted()
  const { theme, setTheme } = useTheme()
  const [scheme, setScheme] = useState(DEFAULT_SCHEME)

  useEffect(restoreScheme, [])

  const open = () => {
    setScheme(currentScheme())
    dialog.current.showModal()
  }

  const select = id => {
    setScheme(id)
    applyScheme(id)
  }

  return (
    <>
      <button
        type="button"
        className="settings-link"
        aria-haspopup="dialog"
        onClick={open}
      >
        Settings
      </button>
      <dialog
        ref={dialog}
        className="settings-dialog"
        aria-labelledby="settings-title"
        onClick={e => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <form method="dialog" className="settings-body">
          <div className="settings-head">
            <strong id="settings-title">Settings</strong>
            <button className="settings-link">Close</button>
          </div>
          <Select
            id="settings-scheme"
            label="Color scheme"
            value={scheme}
            options={SCHEMES}
            onChange={select}
          />
          <Select
            id="settings-mode"
            label="Light or dark"
            value={(mounted && theme) || 'system'}
            options={MODES}
            onChange={setTheme}
          />
        </form>
      </dialog>
    </>
  )
}
