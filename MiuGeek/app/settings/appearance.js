import { icon, state, t } from "../core/preferences.js"
import { activeSeed } from "../photos/scene.js"
import { group, toggle } from "./controls.js"
import { activeShape, dark, palette, previous, swatches } from "../theme/palette.js"
import { asPath, motionOK, vectors } from "../theme/shapes.js"
import { btn } from "../ui/dialogs.js"
import { slider, syncConnected, syncSwitch } from "../../mini-material3/controls.js"
import { $ } from "../../mini-material3/dom.js"

const circleIndex = 8
const swatchMotion = new WeakMap()
function swatchIcon(i) {
  return `<span class="swatchArt"><svg viewBox="-180 -180 20360 20360" aria-hidden="true">
 <defs><clipPath id="chip${i}"><path id="edge${i}"/></clipPath></defs>
 <g clip-path="url(#chip${i})">
 <rect width="20000" height="20000" fill="var(--s1)"/>
 <path d="M10000 0H20000V10000H10000Z" fill="var(--s2)"/>
 <path d="M10000 10000H20000V20000H10000Z" fill="var(--s3)"/>
 </g><use class="swatchEdge" href="#edge${i}" fill="none" stroke="var(--p)" stroke-width="550"/></svg>${icon('check')}</span>`
}
function animateSample(path, target, animate) {
  let m = swatchMotion.get(path)
  if (!m || !animate || !motionOK()) {
    if (m) cancelAnimationFrame(m.frame)
    path.setAttribute('d', asPath(vectors(target)[0]))
    swatchMotion.set(path, { shape: target, goal: target, frame: 0 })
    return
  }
  if (m.goal === target) return
  m.goal = target
  // Finish the current segment briefly before starting a different pair.
  if (m.frame && target !== m.a && target !== m.b) {
    m.fast = true
    return
  }
  if (m.frame) {
    cancelAnimationFrame(m.frame)
  } else {
    if (m.shape === target) return
    m.a = Math.min(m.shape, target)
    m.b = Math.max(m.shape, target)
    m.position = Number(m.shape === m.b)
  }
  m.fast = false
  const [from, to] = vectors(10 + 10 * m.a + m.b)
  const dest = Number(target === m.b),
    origin = m.position
  const duration = 430 * Math.max(0.28, Math.abs(origin - dest) ** 0.55)
  let last = performance.now(),
    elapsed = 0
  function tickSwatch(now) {
    if (!path.isConnected) return
    elapsed += Math.max(0, now - last) * (m.fast ? 4 : 1)
    last = now
    const s = motionOK() ? Math.min(1, elapsed / duration) : 1
    const x = s * 9.5
    const ease = s === 1 ? 1 : 1 - Math.exp(-0.8 * x) * (Math.cos(0.6 * x) + (4 / 3) * Math.sin(0.6 * x))
    m.position = origin + (dest - origin) * ease
    path.setAttribute('d', asPath(from.map((v, i) => Math.round(v + (to[i] - v) * m.position))))
    if (s < 1) {
      m.frame = requestAnimationFrame(tickSwatch)
      return
    }
    m.frame = 0
    m.shape = target
    if (m.goal !== target) {
      const next = m.goal
      m.goal = target
      animateSample(path, next, true)
    }
  }
  m.frame = requestAnimationFrame(tickSwatch)
}
function refreshPalette(animate = true) {
  const panel = $('#sections')
  if (!panel) return
  const seed = activeSeed().toLowerCase()
  const header = panel.querySelector('.sample small')
  if (header) header.textContent = seed.toUpperCase()
  const undo = panel.querySelector('[data-do="undoColor"]')
  if (undo) undo.hidden = !previous.length
  const custom = panel.querySelector('#seed')
  if (custom) custom.value = seed
  const selected = swatches.indexOf(seed)
  for (const el of panel.querySelectorAll('.choices button,.custom label')) {
    const c = el.dataset.value
    const active = c ? c === seed : selected === -1
    const surface = el.querySelector('.swatchArt')
    const toneKey = (c || seed) + state.harmony + dark + (!c && active)
    if (surface.dataset.tone !== toneKey) {
      surface.dataset.tone = toneKey
      const colors = palette(c || seed, state.harmony, dark)
      surface.style.setProperty('--s1', !c && !active ? seed : colors.p)
      surface.style.setProperty('--s2', !c && !active ? seed : colors.sand)
      surface.style.setProperty('--s3', !c && !active ? seed : colors.mint)
    }
    if (c) el.setAttribute('aria-pressed', String(active))
    el.classList.toggle('selected', active)
    animateSample(surface.querySelector('clipPath path'), active ? activeShape : circleIndex, animate)
  }
  syncConnected(panel.querySelectorAll('[data-key="harmony"]'), state.harmony, icon('check'))
  syncSwitch(panel.querySelector('[data-key="photoAccent"]'), state.photoAccent, icon(state.photoAccent ? 'check' : 'close'))
}
function paletteBody() {
  const sw = swatches
    .map(
      (c, i) =>
        `<button type="button" data-do="color" data-value="${c}" aria-label="${c}">${swatchIcon(i)}</button>`,
    )
    .join('')
  return (
    group('mode', ['auto', 'light', 'dark']) +
    `<div class="block colors"><div class="head"><div class="sample"><div>${t('color')}<small>${activeSeed().toUpperCase()}</small></div></div>
 <div>${btn('undoColor', 'undo', 'undoColor')}<button data-do="random" class="pill filled">${icon('shuffle')}${t('random')}</button></div></div>
 <div class="choices">${sw}</div><div class="custom"><label>${swatchIcon(8)}<input id="seed" type="color" value="${activeSeed()}">${t('custom')}</label></div></div>` +
    group('harmony', ['calm', 'expressive', 'vivid']) +
    toggle('fonts', 'fontsHint') +
    toggle('glass')
  )
}
function photosBody() {
  const nasa = state.source === 'nasa'
  const daily = nasa && state.nasaMode === 'daily'
  const plant = state.source === 'inat'
  const eco = state.quality === 'eco'
  const note = nasa ? t(daily ? 'nasaDailySource' : 'nasaCollection') : t(plant ? 'plants' : 'landscape')
  const width = nasa ? '' : ' · ' + (plant ? (eco ? '≤ 1024' : '≤ 2048') : (eco ? '960' : '1920')) + ' px'
  return (
    toggle('art') +
    toggle('photoAccent', 'photoHint') +
    toggle('wallpaper', 'wallHint') +
    group(
      'source',
      ['commons', 'inat', 'nasa'],
      `<div class="providerNote" data-pref="source">${icon(plant || nasa ? 'image' : 'filter_hdr')}${note}${width}</div>`,
    ) +
    (nasa ? group('nasaMode', ['collection', 'daily']) : '') +
    (!daily ? group('quality', ['eco', 'fine']) : '') +
    (nasa && !daily ? toggle('nasaClips', 'nasaClipsHint') : '') +
    slider({ id: 'intensity', outputId: 'amount', label: t('tint'), value: state.tint, suffix: '%' }) +
    `<button class="row openPhotos" data-do="credit">${icon('image')}${t('photos')}${icon('chevron_right')}</button>` +
    toggle('disk', 'diskHint') +
    toggle('prefetch', 'aheadHint') +
    `<button class="row" data-do="purge"><span>${t('purge')}<small id="cacheState"></small></span>${icon('delete')}</button>`
  )
}

export { paletteBody, photosBody, refreshPalette }
