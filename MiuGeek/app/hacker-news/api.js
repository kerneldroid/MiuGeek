// Public, read-only official Hacker News Firebase API. See https://github.com/HackerNews/API.
const origin = 'https://hacker-news.firebaseio.com'
const site = 'https://news.ycombinator.com'
const feeds = Object.freeze({ top: 'topstories.json', new: 'newstories.json' })
const limitStories = 4
const limitCandidates = 12
const concurrency = 3
const timeoutMs = 9000
const maxJsonBytes = 64 * 1024
const ttlMs = 10 * 60 * 1000
const retainMs = 6 * 60 * 60 * 1000
const validId = id => Number.isSafeInteger(id) && id > 0
const validFeed = feed => Object.hasOwn(feeds, feed)
const discussionURL = id => validId(id) ? site + '/item?id=' + id : site + '/'
const feedURL = feed => site + (feed === 'new' ? '/newest' : '/')
const entities = Object.freeze({ amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' })
function titleText(value) {
  if (typeof value !== 'string') return ''
  return value.slice(0,2048).replace(/&(#(?:x[\da-f]{1,6}|\d{1,7})|[a-z]{2,8});/gi, (raw, code) => {
    if (code[0] !== '#') return Object.hasOwn(entities,code.toLowerCase()) ? entities[code.toLowerCase()] : raw
    const hex = code[1].toLowerCase() === 'x'
    const cp = parseInt(code.slice(hex ? 2 : 1),hex ? 16 : 10)
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : ' '
  }).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,240)
}
function storyURL(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\]/.test(value) || !/^https?:\/\//i.test(value)) return null
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null
    return url.href
  } catch { return null }
}
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null
function storyFromItem(item, id) {
  if (!item || item.id !== id || !validId(id) || item.type !== 'story' || item.dead || item.deleted) return null
  const title = titleText(item.title)
  if (!title) return null
  return { id, title, url:storyURL(item.url), score:count(item.score), comments:count(item.descendants) }
}
function cleanCached(entry, now = Date.now()) {
  if (!entry || entry.version !== 1 || !Number.isSafeInteger(entry.time) ||
      entry.time > now + 30000 || entry.time < now - retainMs || !Array.isArray(entry.stories)) return null
  const stories = [], seen = new Set()
  for (const story of entry.stories.slice(0,limitStories)) {
    if (!story || !validId(story.id) || seen.has(story.id) || typeof story.title !== 'string' || !story.title.trim()) continue
    const row = { id:story.id,title:story.title.slice(0,240),url:storyURL(story.url),score:count(story.score),comments:count(story.comments) }
    seen.add(row.id)
    stories.push(row)
  }
  return { version:1,time:entry.time,stories,partial:entry.partial === true }
}
function shouldKeepStories(previous, incoming, now = Date.now()) {
  const saved = cleanCached(previous,now)
  return incoming.partial && Boolean(saved && saved.stories.length > incoming.stories.length)
}
async function json(path, signal, fetchImpl) {
  if (signal.aborted) throw signal.reason || new Error('HN canceled')
  const response = await fetchImpl(origin + '/v0/' + path, {
    method:'GET', mode:'cors', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    cache:'no-store', signal, headers:{ Accept:'application/json' },
  })
  if (!response.ok || response.redirected || (response.url && response.url !== origin + '/v0/' + path)) throw new Error('HN request failed')
  if (!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') || '') ||
      Number(response.headers.get('content-length') || 0) > maxJsonBytes || !response.body) {
    throw new Error('HN unexpected response')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', {fatal:true})
  let bytes = 0, text = '', doneReading = false
  try {
    for (;;) {
      if (signal.aborted) throw signal.reason || new Error('HN canceled')
      const {done,value} = await reader.read()
      if (done) { doneReading = true; break }
      bytes += value.byteLength
      if (bytes > maxJsonBytes) throw new Error('HN response too large')
      text += decoder.decode(value,{stream:true})
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    if (!doneReading) void reader.cancel().catch(()=>{})
    reader.releaseLock()
  }
}
async function loadStories(feed, { signal, fetchImpl = fetch } = {}) {
  if (!validFeed(feed)) throw new TypeError('Unknown Hacker News feed')
  const deadline = AbortSignal.timeout(timeoutMs)
  const request = signal ? AbortSignal.any([deadline,signal]) : deadline
  const listed = await json(feeds[feed],request,fetchImpl)
  if (!Array.isArray(listed)) throw new Error('Invalid HN feed')
  const ids = [...new Set(listed.slice(0,48).filter(validId))].slice(0,limitCandidates)
  const stories = []
  let errors = 0
  for(let i=0;i<ids.length && stories.length<limitStories;i+=concurrency) {
    if (request.aborted) break
    const batch = await Promise.all(ids.slice(i,i+concurrency).map(async id => {
      try { return storyFromItem(await json('item/' + id + '.json',request,fetchImpl),id) }
      catch { errors++; return null }
    }))
    stories.push(...batch.filter(Boolean))
  }
  if (signal?.aborted || (request.aborted && !stories.length)) throw request.reason || new Error('HN canceled')
  if ((errors || (listed.length && !ids.length)) && !stories.length) throw new Error('HN stories unavailable')
  return {version:1,time:Date.now(),stories:stories.slice(0,limitStories),partial:errors>0}
}
export { cleanCached, discussionURL, feedURL, limitStories, loadStories, shouldKeepStories, storyFromItem, storyURL, ttlMs, validFeed }
