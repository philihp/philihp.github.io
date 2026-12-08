// Loads gaitian.wasm and wraps it for the page (and for Node tests).
// The module imports its maths from JavaScript's Math.

const MATH = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
  atan2: Math.atan2, exp: Math.exp, pow: Math.pow,
  fmod: (a, b) => a % b,
  lround: x => (x < 0 ? -Math.round(-x) : Math.round(x)),  // C rounds halves away from zero
}

export async function loadGaitian(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source)
    ? source
    : await (await fetch(source)).arrayBuffer()
  const { instance } = await WebAssembly.instantiate(bytes, { env: MATH })
  const x = instance.exports
  x.__wasm_call_ctors()
  const groups = x.gt_groups()
  const f64 = (ptr, n) => new Float64Array(x.memory.buffer, ptr, n)
  let faceCount = 0

  return {
    groups,
    maxFaces: x.gt_max_faces(),
    // faces: [{ c: [az, el], v: [[az, el] x 3] }]
    setFaces(faces) {
      const input = f64(x.gt_input(), faces.length * 8)
      faces.forEach((f, k) => input.set([...f.c, ...f.v[0], ...f.v[1], ...f.v[2]], k * 8))
      x.gt_set_faces(faces.length)
      faceCount = Math.min(faces.length, x.gt_max_faces())
    },
    setSettings({ kappa = 1, gamma = 2.5, toleranceDuv = 0.004, fullPowerElevation = 30, budgetMilliamps = 20000, latitude = 29.1 } = {}) {
      x.gt_set_settings(kappa, gamma, toleranceDuv, fullPowerElevation, budgetMilliamps, latitude)
    },
    fullLumens: () => x.gt_full_lumens(),
    // One moment: day of year, minutes after midnight (solar time).
    sample(day, minutes) {
      const n = faceCount, G = groups
      const o = f64(x.gt_sample(day, minutes), 8 + 2 * G + 5 + n * (3 + G))
      const at = 8 + 2 * G + 5
      return {
        h: o[0], el: o[1], az: o[2], sun: o[3], mA: o[4], lm: o[5], lit: o[6], sunFace: o[7],
        mean: Array.from(o.subarray(8, 8 + G)),
        peak: Array.from(o.subarray(8 + G, 8 + 2 * G)),
        disc: Array.from(o.subarray(8 + 2 * G, at)),
        rgb: Float64Array.from(o.subarray(at, at + 3 * n)),
        levels: Float64Array.from(o.subarray(at + 3 * n, at + 3 * n + G * n)),
      }
    },
  }
}
