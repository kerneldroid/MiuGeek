// Rebuild persisted preferences from the fields this version understands.
// A migration or partial write should not stop the new-tab page from opening.
import { nasaCredit } from '../photos/nasa-catalog.js'

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const coordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit
const positiveInt = value => Number.isSafeInteger(value) && value > 0
const trimmed = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const choices = Object.freeze({
  language: ['auto', 'en', 'ru', 'zh-CN', 'zh-TW'], mode: ['auto', 'light', 'dark'],
  layout: ['auto', 'mobile', 'desktop'], harmony: ['calm', 'expressive', 'vivid'],
  source: ['commons', 'inat', 'nasa'], nasaMode: ['collection', 'daily'], quality: ['eco', 'fine'], unit: ['C', 'F'],
  engine: ['Google', 'DuckDuckGo'], feed: ['activity', 'releases'], hnMode: ['top', 'new'],
})
function shapeIndex(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value % 8 : 0
}
function validLink(entry) {
  if (!isRecord(entry) || typeof entry.url !== 'string' || entry.url.length > 2048) return null
  let url
  try { url = new URL(entry.url) } catch { return null }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
  const name = trimmed(entry.name, 50)
  const key = trimmed(entry.key, 50)
  return { url: url.href, ...(key && { key }), ...(name ? { name } : !key && { name: url.hostname }) }
}
function cleanShortcuts(saved, fallback = []) {
  if (!Array.isArray(saved)) return structuredClone(fallback)
  return saved.flatMap(entry => {
    if (Array.isArray(entry?.items)) {
      const items = entry.items.map(validLink).filter(Boolean)
      return items.length ? [{ name: trimmed(entry.name, 40) || 'Folder', items }] : []
    }
    const link = validLink(entry)
    return link ? [link] : []
  })
}
function cleanCity(city, fallback) {
  if (!isRecord(city) || !coordinate(city.lat, 90) || !coordinate(city.lon, 180)) return fallback
  const { lat, lon } = city
  if (city.auto === true) return { lat, lon, auto: true, at: positiveInt(city.at) ? city.at : 0 }
  const name = Array.isArray(city.name) && city.name.length === 4 &&
    city.name.every(value => trimmed(value, 140)) ? city.name.map(value => trimmed(value, 140)) :
    trimmed(city.name, 140) || `${lat}, ${lon}`
  return { lat, lon, name }
}
function normalizeStoredPreferences(defaults, raw, customWidgets = []) {
  const saved = isRecord(raw) ? raw : {}
  const prefs = structuredClone(defaults)
  for (const key of Object.keys(defaults))
    if (typeof defaults[key] === 'boolean' && typeof saved[key] === 'boolean') prefs[key] = saved[key]
  for (const [key, values] of Object.entries(choices))
    if (values.includes(saved[key])) prefs[key] = saved[key]
  if (typeof saved.color === 'string' && /^#[a-f\d]{6}$/i.test(saved.color)) prefs.color = saved.color.toLowerCase()
  if (Number.isFinite(saved.tint)) prefs.tint = Math.max(0, Math.min(100, saved.tint))
  if (positiveInt(saved.minutes) && saved.minutes <= 60) prefs.minutes = saved.minutes
  if (positiveInt(saved.epoch)) prefs.epoch = saved.epoch
  prefs.shape = shapeIndex(saved.shape)
  // Migrate the legacy unversioned photo pin once, including in another tab.
  prefs.photoVersion = positiveInt(saved.photoVersion) ? saved.photoVersion : 3
  if (positiveInt(saved.photoVersion) && (positiveInt(saved.pinned) ||
    (typeof saved.pinned === 'string' && (/^n\d{1,16}$/.test(saved.pinned) || nasaCredit(saved.pinned))))) prefs.pinned = saved.pinned
  prefs.repo = trimmed(saved.repo, 180)
  prefs.city = cleanCity(saved.city, prefs.city)
  prefs.links = cleanShortcuts(saved.links, prefs.links)
  prefs.customWidgets = customWidgets
  const allowed = [...defaults.order, ...customWidgets.map(widget => widget.id)]
  const allowedSet = new Set(allowed)
  const savedOrder = Array.isArray(saved.order) ? saved.order.filter(id => allowedSet.has(id)) : []
  prefs.order = [...new Set([...savedOrder, ...allowed])]
  for (const widget of customWidgets) prefs[widget.id] = saved[widget.id] !== false
  return prefs
}

export { cleanShortcuts, normalizeStoredPreferences, shapeIndex }
