// AndroidX LinearWavyProgressIndicator, adapted to a countdown and SVG.
// Compute just the visible subcurves. Both round caps follow their local phase.
function createWavyProgress({ element, reading, motionOK, reduced }) {
  let width = 0,
    frame = 0,
    phase = 0,
    amplitude = 0,
    goal = 0,
    from = 0,
    start = 0,
    previous = 0,
    svg
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries)
      if (entry.target === svg) {
        width = entry.contentRect.width
        sync()
      }
  })
  function ease(t, up) {
    const curve = (a, b, u) => 3 * u * (1 - u) * (a * (1 - u) + b * u) + u * u * u
    let lo = 0,
      hi = 1
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2
      if (curve(up ? 0.2 : 0.3, up ? 0 : 0.8, m) < t) lo = m
      else hi = m
    }
    return curve(0, up ? 1 : 0.15, (lo + hi) / 2)
  }
  function plot(end) {
    let path = '',
      x = 2
    if (end <= x) return ''
    if (amplitude < 0.001) return 'M2 5H' + end
    // The control point sits twice as far from the axis as the crest.
    for (let k = Math.floor(phase / 20); x < end; k++) {
      const a = 2 + k * 20 - phase,
        b = Math.min(end, a + 20)
      if (b <= x) continue
      const u = (x - a) / 20,
        v = (b - a) / 20,
        h = 12 * amplitude * (k % 2 ? -1 : 1)
      const y = 5 + h * u * (1 - u)
      if (!path) path = 'M2 ' + y
      path +=
        'Q' +
        (x + b) / 2 +
        ' ' +
        (y + (h * (1 - 2 * u) * (v - u)) / 2) +
        ' ' +
        b +
        ' ' +
        (5 + h * v * (1 - v))
      x = b
    }
    return path
  }
  function draw(now) {
    frame = 0
    if (!svg || document.hidden || width < 12) {
      previous = 0
      return
    }
    const moving = motionOK(), { running, remaining, total } = reading()
    const progress = Math.max(0, Math.min(1, remaining / total))
    // A timer starts full. Request an immediate wave on play and settle near zero.
    const target = running && progress > 0.1 ? 1 : 0
    if (goal !== target) {
      goal = target
      start = now
      from = amplitude
    }
    const time = Math.min(1, Math.max(0, (now - start) / 500))
    amplitude = !moving || time === 1 ? goal : from + (goal - from) * ease(time, goal > from)
    if (moving && previous && amplitude) phase = (phase + Math.max(0, now - previous) * 0.04) % 40
    previous = now
    const head = 2 + (width - 4) * progress,
      tail = progress ? head + 8 : 2
    svg.children[0].setAttribute('d', tail < width - 2 ? 'M' + tail + ' 5H' + (width - 2) : '')
    svg.children[1].setAttribute('d', plot(head))
    svg.children[2].setAttribute('d', tail < width - 5 ? 'M' + (width - 4) + ' 5h.01' : '')
    if (moving && ((running && remaining > 0) || (time < 1 && from !== goal)))
      frame = requestAnimationFrame(draw)
    else previous = 0
  }
  function sync() {
    cancelAnimationFrame(frame)
    const next = element()
    if (next !== svg) {
      observer.disconnect()
      svg = next
      width = 0
      if (svg) observer.observe(svg)
    }
    draw(performance.now())
  }
  reduced.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  return sync
}

export { createWavyProgress }
