// The viewer settings as GET parameters, so that a reload or a shared link shows the same
// dome. These functions are pure: penrose.js reads the address and writes it. A setting at
// its default value has no parameter. A parameter with a value that is not valid gives the default.

const choice = (init, ...values) => ({
  init,
  parse: text => (values.includes(text) ? text : init),
  format: String,
})

const flag = init => ({
  init,
  parse: text => (text === '1' ? true : text === '0' ? false : init),
  format: on => (on ? '1' : '0'),
})

const number = (init, min, max, digits = 0) => {
  const round = n => Number(n.toFixed(digits))
  const valid = n => Number.isFinite(n) && n >= min && n <= max
  return {
    init,
    parse: text => (text.trim() !== '' && valid(Number(text)) ? round(Number(text)) : init),
    format: n => String(valid(n) ? round(n) : init),
  }
}

const FIELDS = {
  area: choice('all', 'all', 'cap'),
  detail: number(60, 0, 1000), // the number in the size file name; a larger number is a smaller tile
  layout: choice('zero', 'zero', 'cuts'),
  view: choice('master', 'master', 'inside', 'plan'),
  color: choice('two', 'two', 'star', 'sector'),
  borders: flag(true),
  frame: flag(false),
  marks: flag(true),
  cut: choice('rejoin', 'rejoin', 'halves'),
  radius: number(4.88, 1, 50, 2), // m
  section: number(0, 0, 999), // as on the cards: 1 is S01, and 0 is no selection
  yaw: number(0, 0, 359), // degrees
  pitch: number(43, 3, 90), // degrees
}

const ENTRIES = Object.entries(FIELDS)

export const DEFAULTS = Object.fromEntries(ENTRIES.map(([name, { init }]) => [name, init]))

// '?view=plan' -> all the settings
export const parseSettings = search => {
  const params = new URLSearchParams(search)
  return Object.fromEntries(ENTRIES.map(([name, { init, parse }]) =>
    [name, params.has(name) ? parse(params.get(name)) : init]))
}

// All the settings -> '?view=plan', or '' when all are defaults. Parameters in `search` that
// are not viewer settings stay.
export const formatSettings = (settings, search = '') => {
  const others = [...new URLSearchParams(search)].filter(([name]) => !Object.hasOwn(FIELDS, name))
  const ours = ENTRIES
    .map(([name, { init, format }]) => [name, format(settings[name]), format(init)])
    .filter(([, text, standard]) => text !== standard)
    .map(([name, text]) => [name, text])
  const query = new URLSearchParams([...others, ...ours]).toString()
  return query && `?${query}`
}

const DEGREE = Math.PI / 180
export const toRadians = degrees => degrees * DEGREE
export const toDegrees = radians => Math.round(radians / DEGREE)
export const toHeading = radians => ((toDegrees(radians) % 360) + 360) % 360

// 'cap_size85.json' -> 85. The full-size files have no number: they are 60.
export const detailOf = file => Number(/size(\d+)\.json$/.exec(file)?.[1] ?? DEFAULTS.detail)
