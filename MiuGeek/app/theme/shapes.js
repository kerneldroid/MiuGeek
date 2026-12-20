import { root, state } from "../core/preferences.js"
import { curveData } from "../../assets/paths.js"
import { $ } from "../../mini-material3/dom.js"
import { spring } from "../../mini-material3/motion.js"

let themeQuery
// Web projection of AndroidX Morph's matched cubic pairs. Each SVG references
// one of four live paths. Shape geometry is independent of widget dimensions.
let reduced
const motionOK = () => state.motion && !reduced.matches
const shapeSVG = (n) =>
  `<svg aria-hidden="true" class="shape" viewBox="-250 -250 20500 20500"><use href="#shape${n}"/></svg>`
const decoded = new Map()
function vectors(key) {
  if (!decoded.has(key))
    decoded.set(
      key,
      curveData[key].map((encoded) => {
        const bytes = Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0)),
          view = new DataView(bytes.buffer)
        return Int16Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(i * 2))
      }),
    )
  return decoded.get(key)
}
const asPath = (points) => 'M' + points.at(-2) + ' ' + points.at(-1) + 'C' + points.join(' ') + 'Z'
let shapeNow,
  shapeFrame = 0,
  pendingShape
function morph(index) {
  if (!$('#shape0')) return
  if (!motionOK()) pendingShape = undefined
  if (shapeFrame && motionOK()) {
    pendingShape = index
    return
  }
  if (index === shapeNow && !shapeFrame) return
  cancelAnimationFrame(shapeFrame)
  shapeFrame = 0
  const first = shapeNow === undefined || !motionOK() || index === shapeNow
  const pairs = [0, 3, 5, 2].map((off, i) => {
    const a = (shapeNow + off) % 8,
      b = (index + off) % 8,
      path = $('#shape' + i)
    if (first) {
      path.setAttribute('d', asPath(vectors(b)[0]))
      return
    }
    const pair = vectors(10 + Math.min(a, b) * 10 + Math.max(a, b))
    return [path, pair[+(a > b)], pair[+(b > a)]]
  })
  shapeNow = index
  if (first) return
  const start = performance.now()
  function frame(now) {
    const s = Math.min(1, Math.max(0, (now - start) / 510)),
      x = s * 0.51 * Math.sqrt(380)
    const t = s === 1 ? 1 : 1 - Math.exp(-0.8 * x) * (Math.cos(0.6 * x) + (4 / 3) * Math.sin(0.6 * x))
    for (const [el, a, b] of pairs)
      el.setAttribute('d', asPath(a.map((v, i) => Math.round(v + (b[i] - v) * t))))
    if (s < 1) shapeFrame = requestAnimationFrame(frame)
    else {
      shapeFrame = 0
      const n = pendingShape
      pendingShape = undefined
      if (n !== undefined) morph(n)
    }
  }
  shapeFrame = requestAnimationFrame(frame)
}

function initShapes() {
  themeQuery = matchMedia('(prefers-color-scheme: dark)')
  // Damped unit step, sampled for CSS linear(). MotionScheme.expressive().
  root.style.setProperty('--fast', spring(0.6, 800, 0.36))
  root.style.setProperty('--spatial', spring(0.8, 380, 0.44))
  root.style.setProperty('--effect', spring(1, 1600, 0.18))
  reduced = matchMedia('(prefers-reduced-motion: reduce)')
}

export { asPath, initShapes, morph, motionOK, reduced, shapeSVG, themeQuery, vectors }
