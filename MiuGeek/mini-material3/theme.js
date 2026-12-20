// The theme adapter owns publication; component consumers only read and subscribe.
let current = null
const listeners = new Set()
function getTheme() { return current }
function subscribeTheme(listener, { immediate = true } = {}) {
  if (typeof listener !== 'function') throw new TypeError('Expected a theme listener')
  listeners.add(listener)
  if (immediate && current) listener(current)
  return () => listeners.delete(listener)
}
function publishTheme({ mode, scheme, systemScheme, source, seed, harmony, colors }) {
  const next = { mode, scheme, systemScheme, source, seed, harmony, colors }
  if (current && Object.keys(next).every(key => key === 'colors'
    ? Object.entries(colors).every(([role, color]) => current.colors[role] === color)
    : current[key] === next[key])) return
  current = Object.freeze({ ...next, colors: Object.freeze({ ...colors }) })
  for (const listener of [...listeners]) {
    try { listener(current) } catch (error) { console.error('mini-material3 theme listener', error) }
  }
}
export { getTheme, subscribeTheme, publishTheme }
