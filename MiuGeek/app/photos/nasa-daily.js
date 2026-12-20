import { readPublicJSON } from '../core/public-json.js'

// NASA's documented keyless APOD API. Fetch the listed fields only: no article HTML.
const articleOrigin = 'https://science.nasa.gov'
const imageOrigin = 'https://assets.science.nasa.gov'
const archivePath = '/content/dam/science/cds/apod/apod'
const resizedPath = '/dynamicimage/assets/science/cds/apod/apod'
const imageQuery = '?w=1440&h=1024&fit=clip'
const fields = 'date,post_id,title,permalink,media_type,credit,copyright,hdurl'
const limit = 14
const dailyEndpoint = articleOrigin + '/wp-json/wp/v2/apod-basic?' + new URLSearchParams({per_page:String(limit),_fields:fields})
const nasaGuidance = 'https://www.nasa.gov/nasa-brand-center/images-and-media/'
const nasaProvider = 'NASA Astronomy Picture of the Day'
const months = 'january february march april may june july august september october november december'.split(' ')
const assetSuffix = new RegExp('^/20[0-9]{2}/(?:' + months.join('|') + ')/[A-Za-z0-9][A-Za-z0-9_.-]{0,154}\\.jpe?g$', 'i')
const dayMs = 86400000
const freshness = 30 * 60 * 1000
const failureDelay = 5 * 60 * 1000
const recentDays = 14
const chars = Object.freeze({ amp:'&',nbsp:' ',quot:'"',apos:"'",lt:'<',gt:'>',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“' })

function plainText(value, limit = 250) {
  if (typeof value !== 'string') return ''
  return value.slice(0, 2500).replace(/<[^<>]*>/g, '').replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]+);/gi, (_, entity) => {
    if (entity[0] !== '#') return Object.hasOwn(chars, entity.toLowerCase()) ? chars[entity.toLowerCase()] : ' '
    const hex = entity[1].toLowerCase() === 'x'
    const point = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10)
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : ' '
  }).replace(/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
}

function dayTime(value) {
  if (typeof value !== 'string' || !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(value)) return NaN
  const date = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date : NaN
}
function currentPeriod(value, now) {
  const date = dayTime(value)
  const todayUTC = Math.floor(now / dayMs) * dayMs
  return Number.isFinite(date) && date <= todayUTC && date >= todayUTC - recentDays * dayMs
}
function articleFor(value, date) {
  if (typeof value !== 'string' || !Number.isFinite(dayTime(date))) return ''
  const [year, month, day] = date.split('-')
  const start = articleOrigin + '/image-article/apod-' + year + '-' + months[Number(month) - 1] + '-'
  for (const candidate of new Set([day, String(Number(day))])) {
    const prefix = start + candidate + '-'
    if (value.startsWith(prefix) && /^[a-z0-9][a-z0-9-]{0,180}\/$/.test(value.slice(prefix.length))) return value
  }
  return ''
}
function resizedImage(original) {
  const prefix = imageOrigin + archivePath
  if (typeof original !== 'string' || !original.startsWith(prefix)) return ''
  const suffix = original.slice(prefix.length)
  return assetSuffix.test(suffix) ? imageOrigin + resizedPath + suffix + imageQuery : ''
}
function validDailyImage(value) {
  const prefix = imageOrigin + resizedPath
  return typeof value === 'string' && value.startsWith(prefix) && value.endsWith(imageQuery) &&
    assetSuffix.test(value.slice(prefix.length, -imageQuery.length))
}
function nasaRights(value) {
  // APOD routinely credits independent copyright holders. Hosting alone confers no reuse rights.
  // Only accept entries whose rights credit names NASA and listed NASA missions/centres, not co-owners.
  const credit = plainText(value, 1600).replace(/\s*;\s*h\/t\s*:.*$/i, '')
  const parts = credit.split(/\s*[,;/]\s*|\s+&\s+|\s+and\s+/i)
  const owner = /^(?:NASA(?:'s|’s)?(?:\s+(?:Goddard(?: Space Flight Center)?|Jet Propulsion Laboratory|Scientific Visualization Studio|Goddard Space Flight Center Scientific Visualization Studio|Fermi|Swift|LRO|Lunar Reconnaissance Orbiter|GSFC|JPL(?:-Caltech)?|JSC|KSC|MSFC|Earth Observatory|Artemis(?: II)?|Hubble Space Telescope)(?: Mission| Team)?)?)$/i
  const team = /^(?:(?:Fermi|Swift|LRO)(?: Mission| Team)|(?:NASA )?(?:GSFC|JPL(?:-Caltech)?|JSC|KSC|MSFC)(?: Team)?)$/i
  return owner.test(parts[0]) && parts.slice(1).every(name => owner.test(name) || team.test(name))
}
function cleanDailyRecord(item, now) {
  if (!item || item.media_type !== 'image' || !Number.isSafeInteger(item.post_id) || item.post_id < 1 || !currentPeriod(item.date, now))
    return null
  const dailyHref = articleFor(item.permalink, item.date)
  const src = resizedImage(item.hdurl)
  const title = plainText(item.title)
  const copyright = typeof item.copyright === 'string' ? item.copyright : ''
  const credited = typeof item.credit === 'string' ? item.credit : ''
  if (copyright.length > 1600 || credited.length > 1600) return null
  const rights = plainText(copyright, 1600) || plainText(credited, 1600)
  if (!dailyHref || !src || !title || !nasaRights(rights)) return null
  return {
    id: 'nasa-apod:' + item.date, src, title,
    author: plainText(item.credit, 250) || rights.slice(0, 250),
    dailyDate: item.date, dailyHref, hasVideo: false,
  }
}
function selectDailyMeta(items, now = Date.now()) {
  if (!Array.isArray(items)) return null
  const candidates = items.slice(0, limit).map(item => cleanDailyRecord(item, now)).filter(Boolean)
  candidates.sort((a,b) => b.dailyDate.localeCompare(a.dailyDate))
  return candidates[0] || null
}
function dailyCredit(item) {
  if (!item || item.id !== 'nasa-apod:' + item.dailyDate || !articleFor(item.dailyHref, item.dailyDate)) return null
  const author = plainText(item.author)
  return author ? {href:item.dailyHref, provider:nasaProvider, author, guidance:nasaGuidance, date:item.dailyDate, dailyDate:item.dailyDate} : null
}

function createDailyLoader() {
  let lastGood = null, nextCheck = 0, lastChecked = -Infinity, pending
  async function request(fetchImpl, signal, now) {
    const controller = new AbortController()
    const cancel = () => controller.abort(signal?.reason)
    if (signal?.aborted) throw signal.reason
    signal?.addEventListener('abort', cancel, {once:true})
    const timer = setTimeout(cancel, 6500)
    try {
      const reply = await fetchImpl(dailyEndpoint,{
        method:'GET', mode:'cors', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
        cache:'no-store', signal:controller.signal,
      })
      if (reply.url && reply.url !== dailyEndpoint) throw Error('Unexpected NASA API address')
      const result = selectDailyMeta(await readPublicJSON(reply,{maxBytes:64*1024,signal:controller.signal}), now)
      if (result && (!lastGood || !currentPeriod(lastGood.dailyDate, now) || result.dailyDate >= lastGood.dailyDate)) lastGood = Object.freeze(result)
      nextCheck = now + (result ? freshness : failureDelay)
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      nextCheck = now + failureDelay
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      controller.abort()
    }
    return lastGood && currentPeriod(lastGood.dailyDate, now) ? lastGood : null
  }
  return async ({signal, fetchImpl = fetch, now = Date.now()} = {}) => {
    if (signal?.aborted) throw signal.reason
    if (now >= lastChecked && now < nextCheck) return lastGood && currentPeriod(lastGood.dailyDate, now) ? lastGood : null
    if (!signal && pending) return pending
    lastChecked = now
    const task = request(fetchImpl, signal, now)
    if (signal) return task
    pending = task
    try { return await task } finally { if (pending === task) pending = undefined }
  }
}
const fetchDailyMeta = createDailyLoader()

export {createDailyLoader, dailyCredit, dailyEndpoint, fetchDailyMeta, selectDailyMeta, validDailyImage}
