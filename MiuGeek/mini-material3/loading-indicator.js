// SPDX-License-Identifier: Apache-2.0
// Web adaptation of AndroidX LoadingIndicator.kt and LoadingIndicatorTokens.kt,
// Copyright 2024 The Android Open Source Project. See MiuGeek/NOTICE.md.
import { loadingShapePairs, loadingShapeScale } from './loading-shapes.js'

const segmentDuration = 650
const rotationDuration = 4666
const damping = 0.6
const stiffness = 200
const unit = 20000
const svgNS = 'http://www.w3.org/2000/svg'
let vectors

function decode(text) {
  const bytes = Uint8Array.from(atob(text), char => char.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  return Int16Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(i * 2))
}

function loadingFrameAt(elapsed, still = false) {
  vectors ??= loadingShapePairs.map(pair => pair.map(decode))
  const time = still ? 0 : Math.max(0, elapsed)
  const segment = Math.floor(time / segmentDuration)
  const localSeconds = (time % segmentDuration) / 1000
  const omega = Math.sqrt(stiffness), oscillation = Math.sqrt(1 - damping * damping)
  const phase = localSeconds * omega
  // Sample the AndroidX spring as a damped step, then hold its settled endpoint.
  const raw = localSeconds >= 0.59 ? 1 :
    1 - Math.exp(-damping * phase) * (Math.cos(oscillation * phase) +
      damping / oscillation * Math.sin(oscillation * phase))
  const amount = Math.max(0, Math.min(1, raw))
  const [start, end] = vectors[segment % vectors.length]
  const points = new Int16Array(start.length)
  let xLow = Infinity, yLow = Infinity, xHigh = -Infinity, yHigh = -Infinity
  for (let i = 0; i < start.length; i += 2) {
    const x = points[i] = Math.round(start[i] + (end[i] - start[i]) * amount)
    const y = points[i + 1] = Math.round(start[i + 1] + (end[i + 1] - start[i + 1]) * amount)
    xLow = Math.min(xLow, x); xHigh = Math.max(xHigh, x)
    yLow = Math.min(yLow, y); yHigh = Math.max(yHigh, y)
  }
  const d = `M${points.at(-2)} ${points.at(-1)}C${points.join(' ')}Z`
  const rotation = ((segment + 1 + raw) * 90 + time % rotationDuration / rotationDuration * 360) % 360
  return { d, rotation, centerX: (xLow + xHigh) * .5, centerY: (yLow + yHigh) * .5 }
}

/** Mount the returned element, then set active during a request. Dispose when removing it. */
function createLoadingIndicator({ label = 'Loading', decorative = false, document: doc = document } = {}) {
  const view = doc.defaultView
  const media = view.matchMedia('(prefers-reduced-motion: reduce)')
  const element = doc.createElement('span')
  element.className = 'm3-loading-indicator'
  if (decorative) element.setAttribute('aria-hidden', 'true')
  else {
    element.setAttribute('role', 'progressbar')
    element.setAttribute('aria-label', label)
  }
  element.hidden = true
  const svg = doc.createElementNS(svgNS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${unit} ${unit}`)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const path = doc.createElementNS(svgNS, 'path')
  path.setAttribute('fill', 'currentColor')
  svg.append(path)
  element.append(svg)

  let active = false, disposed = false, frame = 0, epoch
  const center = unit / 2
  function paint(time, still = false) {
    const { d, rotation, centerX, centerY } = loadingFrameAt(time, still)
    path.setAttribute('d', d)
    path.setAttribute('transform', `translate(${center} ${center}) rotate(${rotation.toFixed(2)}) scale(${loadingShapeScale}) translate(${-centerX} ${-centerY})`)
  }
  function moving() {
    return active && element.isConnected && !doc.hidden && !media.matches && doc.documentElement.dataset.motion !== 'false'
  }
  function tick(now) {
    frame = 0
    if (!moving()) return
    epoch ??= now
    paint(now - epoch)
    frame = view.requestAnimationFrame(tick)
  }
  function sync() {
    if (frame) view.cancelAnimationFrame(frame)
    frame = 0
    if (!active) return
    if (moving()) frame = view.requestAnimationFrame(tick)
    else {
      epoch = undefined
      paint(0, true)
    }
  }
  const observer = new view.MutationObserver(sync)
  function setActive(value) {
    if (disposed || active === Boolean(value)) return
    active = Boolean(value)
    element.hidden = !active
    epoch = undefined
    if (active) {
      paint(0, true)
      media.addEventListener('change', sync)
      doc.addEventListener('visibilitychange', sync)
      observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
    } else {
      media.removeEventListener('change', sync)
      doc.removeEventListener('visibilitychange', sync)
      observer.disconnect()
    }
    sync()
  }
  function dispose() { setActive(false); disposed = true }
  return { element, setActive, dispose }
}

export { createLoadingIndicator, loadingFrameAt }
