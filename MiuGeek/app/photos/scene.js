import { ext, icon, label, root, save, state, t, write } from "../core/preferences.js"
import { Nature } from "./provider.js"
import { nasaCredit } from "./nasa-catalog.js"
import { dailyCredit, fetchDailyMeta } from "./nasa-daily.js"
import { nasaMotion } from "./nasa-motion.js"
import { refreshPalette } from "../settings/appearance.js"
import { panel } from "../settings/preferences-panel.js"
import { sections } from "../settings/sections.js"
import { applyTheme, toning } from "../theme/palette.js"
import { motionOK } from "../theme/shapes.js"
import { btn, heading, show } from "../ui/dialogs.js"
import { toast } from "../ui/notifications.js"
import { glyph } from "../../assets/icons.js"
import { $, esc } from "../../mini-material3/dom.js"

const isDaily = ({source,nasaMode}) => source === "nasa" && nasaMode === "daily"
const dailyCheckMs = 30 * 60000
let lastDailyCheck = 0
let memoryNext,
  currentPhoto,
  gradeKey = '',
  sceneBusy = false,
  failed = false,
  started = false,
  volatileCache = false,
  refill
const motion = nasaMotion(() => {
  if (!state.art || !state.photoAccent) return
  applyTheme()
  grade()
  if ($('#settings').open) refreshPalette(false)
})
const activeSeed = () => (state.art && state.photoAccent && currentPhoto ? motion.seed() || currentPhoto.seed : state.color)
function updateSceneVideo() {
  if (!state) return
  motion.update(currentPhoto, $('#art>div:last-child'), state.art && state.source === 'nasa' && !isDaily(state) && currentPhoto?.quality === state.quality && state.nasaClips, motionOK())
}
function grade() {
  if (!$('#grade')) return
  root.style.setProperty('--intensity', state.tint / 100)
  const key = toning.join()
  if (key === gradeKey) return
  gradeKey = key
  // Retain the previous transfer table during the short color dissolve.
  const base = $('#art>div:last-child')
  if (base && !base.querySelector('.scene-video.playing') && motionOK()) {
    const old = $('#grade').cloneNode(true)
    old.id = 'lastGrade'
    $('#lastGrade')?.remove()
    base.querySelector('.previousGrade')?.remove()
    $('#grade').parentNode.append(old)
    const oldImage = base.children[1].cloneNode()
    oldImage.className = 'previousGrade'
    oldImage.style.filter = 'url(#lastGrade)'
    base.append(oldImage)
    const fade = oldImage.animate([{ opacity: state.tint / 100 }, { opacity: 0 }], {
      duration: 340,
      easing: 'ease-out',
    })
    fade.onfinish = () => {
      oldImage.remove()
      old.remove()
    }
  }
  const channels = $('#grade feComponentTransfer').children
  for (let i = 0; i < 3; i++)
    channels[i].setAttribute(
      'tableValues',
      toning.map((c) => (parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) / 255).toFixed(4)).join(' '),
    )
}
function paintScene() {
  const el = $('#art'),
    wide = state.wallpaper && state.art
  root.dataset.wallpaper = wide
  const parent = wide ? document.body : $('#hero')
  if (el.parentNode !== parent) parent.prepend(el)
  grade()
  updateSceneVideo()
  if (!state.art) {
    if (!currentPhoto) started = false
    return
  }
  if (!started) {
    started = true
    loadScene(false)
  } else if (currentPhoto && (currentPhoto.source !== state.source || currentPhoto.quality !== state.quality ||
      (state.source === 'nasa' && currentPhoto.nasaMode !== state.nasaMode) ||
      (state.pinned && currentPhoto.id !== state.pinned)) && !sceneBusy) loadScene(false)
}
function toolbar() {
  $('#controls').innerHTML =
    (state.art
      ? btn('photo', failed || isDaily(state) ? 'refresh' : 'shuffle', failed ? 'retryPhoto' : isDaily(state) ? 'refresh' : 'photo') +
        btn('pin', state.pinned ? 'keep_off' : 'keep', state.pinned ? 'unpin' : 'pin')
      : '') +
    btn('editMode', 'edit', 'editMode') +
    btn('settings', 'settings', 'settings')
  $('#controls').classList.toggle('plain', !state.art)
  if (state.art) {
    const pin = $('#controls [data-do=pin]')
    syncPin()
    pin.disabled = isDaily(state) || !state.disk || !currentPhoto || sceneBusy
    $('#controls [data-do=photo]').disabled = sceneBusy
  }
  const info = $('#infoPhoto')
  info.hidden = !state.art || (!currentPhoto && !failed)
  info.innerHTML = icon(failed ? 'error' : 'info')
  label(info, failed ? 'photoError' : 'photos')
}
const photoConfig = () => ({ quality: state.quality, source: state.source, epoch: state.epoch, nasaMode: state.nasaMode, nasaClips: state.nasaClips, standalone: !ext })
const curatedNASA = config => config.source === 'nasa' && config.nasaMode !== 'daily'
const sceneHistoryKey = 'mg.nasa-seen'
let sessionNASA = []
function nasaHistory(...groups) {
  return [...new Set(groups.flat())].filter(id => nasaCredit(id)).slice(0, 30)
}
function seenNASA() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(sceneHistoryKey))
    if (Array.isArray(saved)) return nasaHistory(sessionNASA, saved)
  } catch {}
  return sessionNASA
}
function rememberNASA(id) {
  sessionNASA = nasaHistory(id, seenNASA())
  // Keep only IDs in this tab's session, not images. This covers reload even
  // with picture storage off or unavailable for the standalone HTML.
  try { sessionStorage.setItem(sceneHistoryKey, JSON.stringify(sessionNASA)) } catch {}
}
function sceneExclusions(config, last, durable = []) {
  return curatedNASA(config) ? nasaHistory(last, seenNASA(), durable) : last ? [last] : []
}
function fillAhead() {
  if (isDaily(state) || !state.disk || !state.prefetch) return Promise.resolve()
  const config = photoConfig()
  const last = currentPhoto?.quality === config.quality ? currentPhoto.id : null
  const exclude = sceneExclusions(config, last)

  if (refill) return refill
  async function start() {
    if (volatileCache) {
      if (!memoryNext) {
        const item = await Nature.random(
          exclude,
          config,
        )
        if (config.epoch === state.epoch) memoryNext = item
      }
      return
    }
    await Nature.fill(curatedNASA(config) ? { ...config, excludeScenes: exclude } : config)
  }
  const task = start().finally(() => {
    if (refill === task) refill = null
  })
  return (refill = task)
}
async function displayScene(item, instant, config) {
  const el = $('#art')
  if (currentPhoto?.id === item.id && currentPhoto?.quality === config.quality && currentPhoto?.w === item.w) {
    currentPhoto = { ...item, source: config.source, quality: config.quality, nasaMode: config.nasaMode }
    updateSceneVideo()
    return
  }
  const layer = document.createElement('div'),
    img = new Image()
  img.alt = ''
  img.draggable = false
  img.src = URL.createObjectURL(item.blob)
  layer.append(img, img.cloneNode())
  try {
    await img.decode()
  } catch (e) {
    URL.revokeObjectURL(img.src)
    throw e
  }
  if (config.epoch !== state.epoch || !state.art) {
    URL.revokeObjectURL(img.src)
    return
  }
  const old = el.lastElementChild
  motion.destroy()
  el.dataset.id = item.id
  currentPhoto = { ...item, source: config.source, quality: config.quality, nasaMode: config.nasaMode }
  applyTheme()
  grade()
  el.append(layer)
  const clear = () => {
    if (old) {
      URL.revokeObjectURL(old.firstChild.src)
      old.remove()
    }
  }
  if (!instant && motionOK()) {
    const fade = layer.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: old ? 420 : 240,
      easing: 'ease-out',
    })
    fade.onfinish = fade.oncancel = clear
  } else clear()
  updateSceneVideo()
  if ($('#settings').open) refreshPalette()
}
function usableDaily(item) {
  return Boolean(dailyCredit(item) && item.blob instanceof Blob && item.blob.type === 'image/webp' &&
    item.blob.size > 0 && item.blob.size <= 4 * 1024 * 1024 &&
    typeof item.seed === 'string' && /^#[0-9a-f]{6}$/i.test(item.seed))
}
async function dailyScene(config) {
  lastDailyCheck = Date.now()
  let cached = usableDaily(currentPhoto) ? currentPhoto : null
  if (!cached && state.disk && !volatileCache) {
    const saved = await Nature.get('apod').catch(() => null)
    if (usableDaily(saved)) cached = saved
  }
  if (cached && !currentPhoto && config.epoch === state.epoch && state.art)
    await displayScene(cached,true,config)
  let item = cached
  try {
    const result = await fetchDailyMeta()
    const meta = Array.isArray(result) ? result[0] : result
    if (dailyCredit(meta) && meta.id !== cached?.id) {
      item = await Nature.dailyPhoto(meta)
      if (config.epoch === state.epoch && state.disk && !volatileCache)
        await Nature.putDaily(item,config.epoch).catch(() => {})
    }
  } catch { /* A failed metadata refresh never invalidates a previously decoded still. */ }
  if (config.epoch !== state.epoch || !state.art) return
  if (!item) {
    if (currentPhoto?.nasaMode === 'daily' && currentPhoto?.dailyFallback) return
    item = await Nature.random([], {...config, nasaMode:'collection', nasaClips:false})
    item = {...item, dailyFallback:true}
  }
  if (config.epoch === state.epoch && state.art) await displayScene(item,!currentPhoto,config)
}
async function loadScene(manual) {
  if (sceneBusy || !state.art) return
  const config = photoConfig()
  sceneBusy = true
  failed = false
  toolbar()
  try {
    if (isDaily(config)) {
      if (state.disk && !volatileCache) {
        try {
          if (((await Nature.get('epoch')) || 0) !== config.epoch && state.epoch === config.epoch)
            await Nature.clear(true,config.epoch)
        } catch { volatileCache = true }
      }
      if (config.epoch === state.epoch) await dailyScene(config)
      return
    }
    let item, cached, durable = []
    const rotate = curatedNASA(config) && (manual || !state.pinned)
    let last = currentPhoto?.quality === config.quality ? currentPhoto.id : null
    try {
      if (state.disk && !volatileCache) {
        if (((await Nature.get('epoch')) || 0) !== config.epoch && state.epoch === config.epoch)
          await Nature.clear(true, config.epoch)
        if (rotate) {
          const previous = await Nature.get('current')
          if (nasaCredit(previous?.id)) cached = previous
          last = last || cached?.id || seenNASA()[0]
          const history = await Nature.get('recent')
          if (Array.isArray(history)) durable = history
        }
        item = await Nature.take(manual ? null : state.pinned, manual || rotate, rotate ? last : null)
      }
    } catch {
      volatileCache = true
      cacheStatus()
    }
    const instant = Boolean(item) && !currentPhoto
    if (!manual && state.pinned && item?.id !== state.pinned) save('pinned', null)
    if (!item) {
      if (volatileCache || !state.disk || !state.prefetch) {
        if (volatileCache && refill) await refill.catch(() => {})
        const exclude = sceneExclusions(config, last, durable)
        const queued = memoryNext && (!rotate || memoryNext.id !== exclude[0]) ? memoryNext : null
        item = queued || await Nature.random(exclude, config).catch(error => {
          if (rotate && !manual && cached) return cached
          throw error
        })
        memoryNext = null
        if (state.disk && !volatileCache)
          await Nature.put(item, config.epoch).catch(() => (volatileCache = true))
      } else {
        await fillAhead().catch(error => {
          if (rotate && !manual && cached) item = cached
          else throw error
        })
        if (!item && config.epoch === state.epoch) {
          item = await Nature.take(null, rotate, rotate ? last : null)
          // Another tab may have promoted the queued scene into current.
          if (rotate && !item) {
            const current = await Nature.get('current')
            if (nasaCredit(current?.id) && current.id !== last) item = current
            else if (!manual && cached) item = cached
          }
        }
      }
    }
    if (config.epoch !== state.epoch || !state.art) return
    if (!item) throw Error('missing')
    await displayScene(item, instant, config)
    if (config.epoch !== state.epoch || !state.art) return
    if (curatedNASA(config) && nasaCredit(item.id)) {
      rememberNASA(item.id)
      if (state.disk && !volatileCache) await Nature.remember(item.id).catch(() => {})
    }
    if (manual && state.pinned) {
      save('pinned', null)
      Nature.pin(null).catch(() => {})
    }
  } catch {
    if (config.epoch !== state.epoch) return
    failed = true
    if (state.art) toast('photoError')
  } finally {
    sceneBusy = false
    toolbar()
    cacheStatus()
    if (reloadScene) {
      reloadScene = false
      queueMicrotask(() => loadScene(true))
    }
  }
  if (config.epoch === state.epoch && state.art && !failed && !state.pinned) {
    try {
      await fillAhead()
      cacheStatus()
    } catch {
      if (config.epoch === state.epoch && state.art) {
        failed = true
        toolbar()
      }
    }
  }
}
function changePhoto() {
  loadScene(true)
}
function syncPin() {
  const pin = $('#controls [data-do=pin]')
  if (!pin) return
  pin.setAttribute('aria-pressed', !!state.pinned)
  pin.querySelector('i').textContent = glyph[state.pinned ? 'keep_off' : 'keep']
  label(pin, state.pinned ? 'unpin' : 'pin')
}
async function pinPhoto() {
  if (isDaily(state) || !currentPhoto || sceneBusy) return
  const held = state.pinned ? null : currentPhoto
  try {
    if (volatileCache) {
      toast('memory')
      return
    }
    await Nature.pin(held)
    save('pinned', held?.id ?? null)
    syncPin()
    if (!held)
      fillAhead().catch(() => {
        failed = true
        toolbar()
      })
  } catch {
    toast('cacheError')
  }
}

let reloadScene = false
async function cacheStatus() {
  const e = $('#cacheState')
  const a = $('[data-key=prefetch]')
  if (a) a.disabled = !state.disk
  if (!e) return
  if (!state.disk || volatileCache) {
    e.textContent = t(state.disk ? 'memory' : 'noCache')
    return
  }
  try {
    const records = await Promise.all(['current', 'next', 'pin', 'apod'].map(Nature.get))
    const size = records.reduce((n, p) => n + (p?.blob?.size || 0), 0)
    e.textContent = (size / 1048576).toFixed(2) + ' MiB'
  } catch {
    e.textContent = t('memory')
  }
}
async function configurePhoto(k, v) {
  const all = !['prefetch', 'nasaClips'].includes(k)
  if (k !== 'purge') state[k] = v
  if (k === 'source' || k === 'quality' || k === 'nasaMode' || k === 'nasaClips') updateSceneVideo()
  if (all) state.pinned = null
  state.epoch = Date.now()
  write('state', state)
  refill = null
  memoryNext = null
  try {
    await Nature.clear(all, state.epoch)
    volatileCache = false
  } catch {
    volatileCache = true
  }
  if (panel.open) sections()
  toolbar()
  if (k === 'purge') {
    reloadScene = false
    failed = false
    toolbar()
    cacheStatus()
    return
  }
  if (!state.art) {
    if (k === 'source' || k === 'quality' || k === 'nasaMode') started = false
    return
  }
  if (k === 'source' || k === 'quality' || k === 'nasaMode' || (k === 'nasaClips' && v && !state.pinned && !currentPhoto?.hasVideo) || (!currentPhoto && state.disk)) {
    if (sceneBusy) reloadScene = true
    else loadScene(true)
  } else if (state.disk) {
    if (k === 'disk' && currentPhoto && !volatileCache)
      await Nature.put(currentPhoto, state.epoch).catch(() => (volatileCache = true))
    if (!state.pinned)
      fillAhead()
        .catch(() => {
          failed = true
          toolbar()
        })
        .finally(cacheStatus)
  }
  cacheStatus()
}
function showCredit() {
  const p = currentPhoto
  if (!p) {
    show(heading('photos') + '<p>' + t(failed ? 'photoError' : 'waiting') + '</p>')
    return
  }
  const plant = /^n\d+$/.test(p.id)
  const daily = dailyCredit(p)
  const nasa = daily || nasaCredit(p.id)
  const link = nasa?.href || (plant
    ? 'https://www.inaturalist.org/photos/' + Number(String(p.id).slice(1))
    : 'https://commons.wikimedia.org/?curid=' + Number(p.id))
  const provider = nasa?.provider || (plant ? 'iNaturalist' : 'Wikimedia Commons')
  const licenseUrl = nasa?.guidance || p.licenseUrl
  const license = nasa ? t('nasaGuidelines') : p.license
  const seed = motion.seed() || p.seed
  const img = $('#art>div:last-child img')
  const data = (p.w || img.naturalWidth) + ' × ' + (p.h || img.naturalHeight)
  show(
    heading('photos') +
      `<div class="photoDetail">
 <img class="original" src="${esc(img.src)}" alt="">
 <h3 dir="auto">${esc(p.title.replace(/\s+--+$/, ''))}</h3>
 <div class="author" dir="auto">${esc(nasa?.author || p.author)}</div>
 <div class="meta">${daily ? '<span>' + esc(p.dailyDate) + '</span>' : ''}<span>${data}</span><span>${Math.round(p.blob.size / 1024)} KiB</span><span><em style="background:${seed}"></em>${seed.toUpperCase()}</span></div>
 <div class="creditRow"><a href="${esc(link)}" target="_blank" rel="noreferrer">${esc(provider)}${icon('arrow_outward')}</a>
 ${licenseUrl ? `<a href="${esc(licenseUrl)}" target="_blank" rel="noreferrer">${esc(license)}${icon('arrow_outward')}</a>` : esc(license)}</div>
 ${isDaily(state) ? '<p><a href="https://science.nasa.gov/apod/" target="_blank" rel="noreferrer">' + t('nasaDailyLatest') + icon('arrow_outward') + '</a></p>' : ''}
 <small>${p.dailyFallback ? t('nasaDailyFallback') + ' ' : ''}${t('adjusted')}</small></div>`,
  )
}

function resetSceneQueue() { memoryNext = null; refill = null }

function initScene() {
  motion.watch(updateSceneVideo)
  window.addEventListener('pagehide', () => motion.destroy())
  window.addEventListener('pageshow', updateSceneVideo)
  const checkDaily = () => {
    if (state?.art && isDaily(state) && !document.hidden && Date.now()-lastDailyCheck >= dailyCheckMs)
      loadScene(false)
  }
  document.addEventListener('visibilitychange',checkDaily)
  setInterval(checkDaily,dailyCheckMs)
  window.addEventListener('online', () => {
    if (state?.art && isDaily(state) && !document.hidden) { loadScene(false); return }
    if (!state.art || !failed || state.pinned) return
    if (!currentPhoto) return loadScene(false)
    fillAhead().then(
      () => {
        failed = false
        toolbar()
      },
      () => {},
    )
  })
}

export { activeSeed, cacheStatus, changePhoto, configurePhoto, currentPhoto, failed, grade, initScene, paintScene, pinPhoto, resetSceneQueue, showCredit, toolbar }
