const widgetApiVersion = 1
const maxRecipeBytes = 16 * 1024
const maxWidgets = 6
// A subset of already granted and CSP-covered public JSON services. No new host grant.
const widgetDataOrigins = Object.freeze([
  'https://api.github.com', 'https://api.open-meteo.com',
])
const widgetSourceKinds = Object.freeze(['githubRepo', 'openMeteo'])
const forbidden = new Set(['__proto__', 'prototype', 'constructor'])
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
// Array iteration methods skip holes, but the widget renderer accesses every item.
const denseArray = value => Array.isArray(value) && Array.from({length: value.length}, (_, index) => owns(value, index)).every(Boolean)
const widgetId = value => typeof value === 'string' && /^widget-[a-z0-9][a-z0-9-]{1,30}$/.test(value)
const boundedText = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && !!v.trim()
function fail(code) { const e = new TypeError(code); e.code = code; throw e }
function only(o, keys, code) { if (!record(o) || Object.keys(o).some(k => !keys.includes(k))) fail(code) }
function validateEndpoint(value) {
  if (!boundedText(value, 1024) || /[\s\u0000-\u001f\u007f]/.test(value) || !/^https:\/\//i.test(value)) fail('widgetBadEndpoint')
  let url
  try { url = new URL(value) } catch { fail('widgetBadEndpoint') }
  if (!widgetDataOrigins.includes(url.origin) || url.username || url.password || value.includes('#')) fail('widgetBadEndpoint')
  for (const key of url.searchParams.keys()) {
    if (/^(?:token|access[-_]?token|api[-_]?key|key|signature|password|secret|auth|authorization)$/i.test(key)) fail('widgetBadEndpoint')
  }
  return url.href
}
function validateSource(source) {
  if (source?.kind === 'githubRepo') {
    only(source, ['kind', 'owner', 'repo'], 'widgetBadEndpoint')
    if (typeof source.owner !== 'string' || typeof source.repo !== 'string' ||
      !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(source.owner) || !/^[a-z0-9_][a-z0-9._-]{0,99}$/i.test(source.repo)) fail('widgetBadEndpoint')
    return { kind: 'githubRepo', owner: source.owner, repo: source.repo }
  }
  if (source?.kind === 'openMeteo') {
    only(source, ['kind', 'latitude', 'longitude'], 'widgetBadEndpoint')
    if (!Number.isFinite(source.latitude) || Math.abs(source.latitude) > 90 ||
      !Number.isFinite(source.longitude) || Math.abs(source.longitude) > 180) fail('widgetBadEndpoint')
    return { kind: 'openMeteo', latitude: source.latitude, longitude: source.longitude }
  }
  fail('widgetBadEndpoint')
}
function endpointFor(source) {
  const valid = validateSource(source)
  if (valid.kind === 'githubRepo') return validateEndpoint('https://api.github.com/repos/' + valid.owner + '/' + valid.repo)
  const query = new URLSearchParams({ latitude: String(valid.latitude), longitude: String(valid.longitude),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day' })
  return validateEndpoint('https://api.open-meteo.com/v1/forecast?' + query)
}
function validateWidget(model) {
  only(model, ['version', 'id', 'title', 'tone', 'layout', 'source', 'items'], 'widgetBadSchema')
  if (model.version !== widgetApiVersion || !widgetId(model.id) || !boundedText(model.title, 52)
    || !Array.isArray(model.items) || model.items.length < 1 || model.items.length > 8 || !denseArray(model.items)) fail('widgetBadSchema')
  const tone = model.tone ?? 'surface'
  if (!['surface', 'primary', 'secondary', 'tertiary'].includes(tone)
    || (model.layout !== undefined && model.layout !== 'grouped')) fail('widgetBadSchema')
  let source = null
  if (model.source !== undefined && model.source !== null) {
    source = validateSource(model.source)
  }
  const items = model.items.map(item => {
    only(item, ['type', 'label', 'value', 'path', 'unit', 'max'], 'widgetBadItem')
    const { type, label, value, path, unit, max } = item
    if (!['text', 'badge', 'metric', 'progress'].includes(type)) fail('widgetBadItem')
    if ((type === 'metric' || type === 'progress') ? !boundedText(label, 60) : label !== undefined) fail('widgetBadItem')
    if (type === 'progress' ? !(typeof value === 'number' && Number.isFinite(value) && value >= 0) :
      !((typeof value === 'string' && value.length <= 240) || (typeof value === 'number' && Number.isFinite(value)))) fail('widgetBadItem')
    if (unit !== undefined && (typeof unit !== 'string' || unit.length > 16 || type !== 'metric')) fail('widgetBadItem')
    if (max !== undefined && (type !== 'progress' || !Number.isFinite(max) || max <= 0 || max > 1e9)) fail('widgetBadItem')
    if (path !== undefined && (!source || !Array.isArray(path) || path.length < 1 || path.length > 8 || !denseArray(path) ||
      path.some(key => !(typeof key === 'number' ? Number.isInteger(key) && key >= 0 && key < 10000 :
        boundedText(key, 60) && !forbidden.has(key))))) fail('widgetBadItem')
    return { type, value, ...(label === undefined ? {} : { label }), ...(path === undefined ? {} : { path: [...path] }),
      ...(unit === undefined ? {} : { unit }), ...(max === undefined ? {} : { max }) }
  })
  return { version: widgetApiVersion, id: model.id, title: model.title, tone, items,
    ...(model.layout === 'grouped' ? { layout: 'grouped' } : {}), ...(source ? { source } : {}) }
}
function parseWidget(text) {
  if (typeof text !== 'string' || text.length > maxRecipeBytes || new TextEncoder().encode(text).length > maxRecipeBytes) fail('widgetTooLarge')
  let parsed
  try { parsed = JSON.parse(text) } catch { fail('widgetBadJson') }
  return validateWidget(parsed)
}
function resolveWidgetValue(item, data) {
  if (!item.path) return item.value
  for (const part of item.path) {
    if (!data || typeof data !== 'object' || forbidden.has(part) || !owns(data, part)) return item.value
    data = data[part]
  }
  if (Number.isFinite(data) && (item.type !== 'progress' || data >= 0)) return data
  if (item.type !== 'progress' && typeof data === 'string') return data.slice(0, 240)
  return item.value
}
export { endpointFor, maxRecipeBytes, maxWidgets, parseWidget, resolveWidgetValue, validateWidget, widgetApiVersion, widgetDataOrigins, widgetSourceKinds }
