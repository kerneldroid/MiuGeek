import { root, shapeIndex, state, write } from "../core/preferences.js"
import { activeSeed, currentPhoto, grade } from "../photos/scene.js"
import { refreshPalette } from "../settings/appearance.js"
import { morph, themeQuery } from "./shapes.js"
import { MC } from "../../assets/color.js"
import { $ } from "../../mini-material3/dom.js"

import { publishTheme } from "../../mini-material3/theme.js"

let appliedRoles
let dark
const swatches = ['#006c62', '#b7424c', '#7651ba', '#4464c5', '#b3531f', '#798528', '#aa3882', '#28738c']
let paletteKey = '',
  toning = [],
  previous = [],
  activeShape = 0
const hex = (h, c, l) => MC.hexFromArgb(MC.Hct.from((h + 720) % 360, c, l).toInt())
function palette(color, style, night) {
  const base = MC.Hct.fromInt(MC.argbFromHex(color)),
    h = base.hue
  const [a, b, c] = { calm: [-27, 37, 17], expressive: [-115, 65, 31], vivid: [104, -110, 48] }[style]
  const tone = (ch, light, dark, offset = 0) => hex(h + offset, ch, night ? dark : light)
  const p = Math.min(84, Math.max(40, base.chroma) + (style === 'vivid' ? 16 : 0))
  return {
    bg: tone(6, 98, 7),
    inverseSurface: tone(10, 20, 90),
    inverseOnSurface: tone(8, 95, 20),
    inversePrimary: tone(p, 80, 40),
    paper: tone(4, 100, 15),
    surface: tone(11, 93, 15),
    high: tone(14, 90, 23),
    text: tone(12, 12, 93),
    sub: tone(11, 33, 79),
    outline: tone(11, 46, 66),
    line: tone(10, 81, 35),
    p: tone(p, 37, 80),
    onp: tone(p, 100, 17),
    pc: tone(c, 90, 26),
    pcText: tone(42, 19, 93),
    sand: tone(c + 5, 91, 26, a),
    sandText: tone(39, 19, 95, a),
    sun: tone(55, 72, 45, a),
    mint: tone(c, 91, 25, b),
    mintText: tone(35, 19, 94, b),
    green: tone(50, 36, 77, b),
    onGreen: tone(14, 100, 14, b),
    lilac: tone(c, 92, 22, 170),
    deep: tone(23, 9, 4),
    shade: tone(32, 24, 13),
    middle: tone(c + 2, 47, 33),
    bright: tone(32, 74, 57, -15),
    shine: tone(25, 98, 83, a),
  }
}
function applyTheme() {
  dark = state.mode === 'auto' ? themeQuery.matches : state.mode === 'dark'
  root.dataset.dark = dark
  root.dataset.layout = state.layout
  root.dataset.motion = state.motion
  root.dataset.glass = state.glass
  root.dataset.fonts = state.fonts
  root.style.colorScheme = dark ? 'dark' : 'light'
  const seed = activeSeed(),
    key = seed + dark + state.harmony
  // Keep legacy shape offsets; NASA's namespaced IDs are alphanumeric.
  const photoId = String(currentPhoto?.id ?? 0)
  const photoNumber = photoId.startsWith('nasa:')
    ? Array.from(photoId).reduce((hash, char) => (31 * hash + char.charCodeAt(0)) >>> 0, 0)
    : Number(photoId.replace(/^n/, ''))
  const offset = state.art && state.photoAccent ? shapeIndex(photoNumber) : 0
  activeShape = shapeIndex(shapeIndex(state.shape) + offset)
  if (key !== paletteKey) {
    paletteKey = key
    const roles = appliedRoles = palette(seed, state.harmony, dark)
    for (const [k, v] of Object.entries(roles)) root.style.setProperty('--' + k, v)
    toning = [roles.deep, roles.shade, roles.middle, roles.bright, roles.shine]
    $('meta[name="theme-color"]').content = roles.bg
  }
  const r = appliedRoles
  publishTheme({ mode: state.mode, scheme: dark ? 'dark' : 'light', systemScheme: themeQuery.matches ? 'dark' : 'light',
    source: state.art && state.photoAccent && currentPhoto ? 'photo' : 'accent', seed, harmony: state.harmony,
    colors: { background: r.bg, surface: r.surface, surfaceHigh: r.high, onSurface: r.text, onSurfaceVariant: r.sub,
      outline: r.outline, primary: r.p, onPrimary: r.onp, primaryContainer: r.pc, onPrimaryContainer: r.pcText,
      secondaryContainer: r.sand, onSecondaryContainer: r.sandText, tertiaryContainer: r.mint, onTertiaryContainer: r.mintText }
  })
  morph(activeShape)
}
function newShape() {
  return (activeShape + 1 + Math.floor(Math.random() * 7)) % 8
}
function chooseColors(values, remember = true) {
  if (remember) {
    const { color, shape, photoAccent, harmony } = state
    previous.push({ color, shape, photoAccent, harmony })
    if (previous.length > 24) previous.shift()
  }
  Object.assign(state, values)
  write('state', state)
  applyTheme()
  grade()
  refreshPalette()
}
function setColor(c) {
  if (c === state.color && !state.photoAccent) return
  chooseColors({ color: c, shape: newShape(), photoAccent: false })
}
function undoColor() {
  if (previous.length) chooseColors(previous.pop(), false)
}
function setPhotoAccent(on) {
  chooseColors({ photoAccent: on, shape: newShape() })
}
function setHarmony(harmony) {
  chooseColors({ harmony, shape: newShape() })
}
function generatePalette() {
  const base = MC.Hct.fromInt(MC.argbFromHex(activeSeed()))
  const h = (base.hue + 73 + Math.random() * 203) % 360
  const style = ['calm', 'expressive', 'vivid'].filter((x) => x !== state.harmony)[
    Math.floor(Math.random() * 2)
  ]
  chooseColors({
    harmony: style,
    color: hex(h, 38 + Math.random() * 43, 36 + Math.random() * 23),
    shape: newShape(),
    photoAccent: false,
  })
}
// A swatch keeps its own position on a matched AndroidX circle/shape pair.
// A tap during a morph reverses from the displayed frame, without a geometry jump.

export { activeShape, applyTheme, dark, generatePalette, palette, previous, setColor, setHarmony, setPhotoAccent, swatches, toning, undoColor }
