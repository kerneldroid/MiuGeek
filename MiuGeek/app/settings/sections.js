import { ext, icon, save, state, t, write } from "../core/preferences.js"
import { home } from "../home.js"
import { drawEditor, editing } from "../layout/editor.js"
import { edges, resizeRails } from "../layout/overflow.js"
import { cacheStatus, configurePhoto } from "../photos/scene.js"
import { hideList } from "../search/omnibox.js"
import { enginePicker } from "../search/providers.js"
import { paletteBody, photosBody, refreshPalette } from "./appearance.js"
import { group, toggle } from "./controls.js"
import { bindLanguagePicker, languagePicker } from "./language.js"
import { categories, modal, panel, section, setSection } from "./preferences-panel.js"
import { setHarmony, setPhotoAccent } from "../theme/palette.js"
import { motionOK } from "../theme/shapes.js"
import { heading } from "../ui/dialogs.js"
import { cityName, loadWeather } from "../weather/forecast.js"
import { timerAction } from "../widgets/clock.js"
import { syncConnected, syncSwitch } from "../../mini-material3/controls.js"
import { $, esc, focusQuietly, rememberFocus, restoreFocus, showDialog } from "../../mini-material3/dom.js"

function settingsBody(key) {
  switch (key) {
    case 'general':
      return (
        languagePicker() +
        group('layout', ['auto', 'mobile', 'desktop']) +
        toggle('siteIcons', ext ? 'iconHint' : 'directHint') +
        toggle('motion')
      )
    case 'pictures':
      return photosBody()
    case 'theme':
      return paletteBody()
    case 'widgets':
      return (
        toggle('clock') +
        toggle('hours') +
        toggle('seconds') +
        `<button class="row" data-do="repoSetup"><span>GitHub<small>${esc(state.repo || t('repoAdd'))}</small></span>${icon('chevron_right')}</button>` +
        `<button data-do="location" class="row"><span>${t('location')}<small>${esc(cityName())}</small></span>${icon('chevron_right')}</button>` +
        group('unit', ['C', 'F']) +
        `<div class="block"><a href="https://open-meteo.com/" rel="noreferrer" target="_blank">Open-Meteo · Best Match${icon('arrow_outward')}</a></div>`
      )
    case 'search':
      return (
        enginePicker(true) +
        (ext ? toggle('suggestions', 'send') : '<div class="block">' + t('localOnly') + '</div>') +
        toggle('recent', 'keep') +
        toggle('newTab') +
        `<button class="row" data-do="clearHistory">${t('clearHistory')}${icon('delete')}</button>`
      )
  }
}
const keywords = {
  engine: 'движок поиск браузер поисковик google duckduckgo',
  repoSetup: 'git репозиторий релиз tracker github',
  glass: 'glassmorphism blur прозрачность размытие глассморфизм стекло 玻璃 模糊',
  fonts: 'expressive typography font шрифт типографика 字体 字型',
  siteIcons: 'favicon значок иконки ярлыки shortcuts 图标 圖示',
  layout: 'mobile desktop телефон компьютер экран адаптивный',
  color: 'цвет оттенок палитра hex цветовая схема colour color palette',
  mode: 'theme dark light ночь темная светлая режим',
  motion: 'animation анимации эффекты движение',
  language: 'язык language 中文 english русский',
  disk: 'cache кэш кеш хранение память',
  purge: 'cache кэш кеш очистить удалить',
  prefetch: 'cache кэш кеш предзагрузка',
  nasaMode: 'NASA APOD astronomy picture of the day фото дня 宇宙 每日天文图',
  nasaClips: 'space nasa video animation видео космос клипы анимация 视频 影片',
  location: 'погода город геолокация weather 天气 天氣',
  unit: 'погода градусы температура weather 天气 天氣',
  clock: 'время time',
  hours: 'часы время time',
  seconds: 'часы время time',
  wallpaper: 'фон обои background wallpaper',
  photoAccent: 'цвет палитра акцент color',
  recent: 'история запросы history',
  clearHistory: 'история запросы history',
}
const normalizeSearch = (s) =>
  s.normalize('NFKC').toLowerCase().replaceAll('ё', 'е').trim().replace(/\s+/g, ' ')
let sectionFade, beforeSearch
let filterRevision = 0
function syncSearchRail(searching, tabs, top) {
  if (searching === panel.hasAttribute('data-filtering')) return null
  filterRevision++
  panel.toggleAttribute('data-filtering', searching)
  if (searching) {
    if (tabs.contains(document.activeElement)) focusQuietly($('.head h2', panel))
    // Interaction stops before the fade; reopening waits for the rail to be visible.
    tabs.setAttribute('inert', '')
    tabs.setAttribute('aria-hidden', 'true')
    beforeSearch = { key: section, top }
    return null
  }
  const revision = filterRevision
  const restore = () => {
    if (revision !== filterRevision) return
    tabs.removeAttribute('inert')
    tabs.removeAttribute('aria-hidden')
  }
  const slot = tabs.parentElement
  const motion = panel.open && motionOK()
    ? [...(slot.getAnimations?.() ?? []), ...(slot.parentElement.getAnimations?.() ?? [])]
    : []
  if (motion.length) Promise.allSettled(motion.map(animation => animation.finished)).then(restore)
  else restore()
  const previous = beforeSearch
  beforeSearch = null
  return panel.open && previous?.key === section ? previous : null
}
function restoreBrowseScroll(body, { key, top }) {
  const revision = filterRevision
  body.scrollTop = top
  const clamped = body.scrollTop
  if (clamped >= top || !motionOK()) return
  // The expanded search viewport can briefly have a smaller scroll range.
  const motion = body.parentElement.getAnimations?.() ?? []
  Promise.allSettled(motion.map(animation => animation.finished)).then(() => {
    if (panel.open && revision === filterRevision && section === key && body.scrollTop === clamped)
      body.scrollTop = top
  })
}
function sections(filterOnly = false, { animate = true, preserveScroll = false } = {}) {
  const query = normalizeSearch($('#filter').value),
    terms = query.split(' ')
  const tabs = $('.tabs', panel),
    body = $('#sections', panel),
    scroll = body.scrollTop
  const previous = syncSearchRail(Boolean(query), tabs, scroll)
  if (!tabs.children.length) {
    tabs.innerHTML = Object.keys(categories)
      .map(k => `<button type="button" data-do="section" data-key="${k}"></button>`)
      .join('')
    resizeRails.observe(tabs)
  }
  for (const b of tabs.children) {
    const k = b.dataset.key, title = t(k)
    if (b.dataset.title !== title) {
      b.innerHTML = icon(categories[k]) + esc(title)
      b.dataset.title = title
    }
    b.setAttribute('aria-pressed', String(!query && k === section))
  }
  const fragment = document.createDocumentFragment(),
    ids = []
  for (const k of Object.keys(categories)) {
    if (!query && section !== k) continue
    const box = document.createElement('section')
    box.dataset.section = k
    box.innerHTML = (query ? '<h3>' + t(k) + '</h3>' : '') + '<div class="rows">' + settingsBody(k) + '</div>'
    const rows = box.lastElementChild
    for (const r of [...rows.children]) {
      const key =
        r.dataset.key ||
        r.querySelector('[data-key]')?.dataset.key ||
        r.dataset.do ||
        r.dataset.pref ||
        (r.matches('.colors')
          ? 'color'
          : r.querySelector('#intensity')
            ? 'tint'
            : r.querySelector('#lang')
              ? 'language'
              : '')
      const label = normalizeSearch([t(k), r.textContent, key, keywords[key] || ''].join(' '))
      if (!terms.every((term) => label.includes(term))) {
        r.remove()
        continue
      }
      ids.push(k + '-' + key)
    }
    if (rows.children.length) fragment.append(box)
  }
  const sig = String(Boolean(query)) + ids.join(',')
  const changed = body.dataset.signature !== sig
  if (filterOnly === true && !changed) return
  body.dataset.signature = sig
  if (!ids.length) {
    const message = document.createElement('p')
    message.className = 'noHits'
    message.textContent = t('empty')
    fragment.append(message)
  }
  const same = body.childNodes.length === fragment.childNodes.length &&
    [...body.childNodes].every((node, i) => node.isEqualNode(fragment.childNodes[i]))
  const focused = !same && rememberFocus(body)
  if (!same) {
    body.replaceChildren(fragment)
    bindLanguagePicker()
  }
  const hits = $('#hits', panel), count = query ? String(ids.length) : ''
  if (hits.textContent !== count) hits.textContent = count
  if (changed || !animate) {
    sectionFade?.cancel()
    sectionFade = undefined
  }
  // Only intentional category changes get a small fade, never a positional jump.
  if (changed && animate && !filterOnly && motionOK())
    sectionFade = body.animate?.([{ opacity: 0.82 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
  cacheStatus()
  refreshPalette(false)
  if (focused && panel.open) restoreFocus(body, focused, $('.head h2', panel))
  if (previous) restoreBrowseScroll(body, previous)
  else body.scrollTop = preserveScroll || !changed ? scroll : 0
}
function revealSettingsTab() {
  const rail = $('.tabs', panel), tab = $('[aria-pressed="true"]', rail)
  if (!tab || rail.scrollWidth <= rail.clientWidth) return
  const row = rail.getBoundingClientRect(), item = tab.getBoundingClientRect()
  // Scroll this rail only. scrollIntoView also moves dialog/page ancestors.
  if (item.left < row.left) rail.scrollLeft += item.left - row.left
  else if (item.right > row.right) rail.scrollLeft += item.right - row.right
  edges(rail)
}
function initSettingsShell() {
  panel.innerHTML = heading('settings') +
    `<label class="field">${icon('search')}<input type="search" id="filter" aria-controls="sections"><output id="hits" aria-live="polite"></output></label><div class="panes"><div class="settings-tab-slot"><nav class="tabs"></nav></div><div id="sections"></div></div>`
  const filter = $('#filter', panel)
  filter.oninput = (e) => {
    if (!e.isComposing) sections(true)
  }
  filter.oncompositionend = () => sections(true)
  filter.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape' && filter.value) {
      e.preventDefault()
      e.stopPropagation()
      filter.value = ''
      sections(false, { animate: false })
    }
    if (e.key === 'Enter') focusQuietly($('#sections :is(button:not(:disabled),input,a)', panel))
  }
  panel.addEventListener('close', () => {
    // A translation may have rebuilt the original toolbar opener while open.
    if (document.activeElement === document.body && !modal.open)
      focusQuietly($('#controls [data-do="settings"]'))
  })
}
function settings(key = 'general') {
  const wasOpen = panel.open
  setSection(key)
  if (!$('#filter', panel)) initSettingsShell()
  const filter = $('#filter', panel), rail = $('.tabs', panel), tabScroll = rail.scrollLeft
  const title = $('.head h2', panel), close = $('.head [data-do="close"]', panel)
  title.textContent = t('settings')
  panel.setAttribute('aria-label', title.textContent)
  close.title = t('close')
  close.setAttribute('aria-label', close.title)
  filter.placeholder = t('searchSettings')
  filter.setAttribute('aria-label', filter.placeholder)
  if (!wasOpen) filter.value = ''
  sections(false, { animate: false, preserveScroll: wasOpen })
  if (wasOpen) rail.scrollLeft = tabScroll
  else {
    $('#sections', panel).scrollTop = 0
    showDialog(panel)
    revealSettingsTab()
  }
}
function update(k, v, control = null) {
  if (['source', 'quality', 'disk', 'prefetch', 'nasaMode', 'nasaClips'].includes(k)) return configurePhoto(k, v)
  if (k === 'minutes') {
    save(k, v)
    timerAction('reset')
    modal.close()
    return
  }
  if (k === 'links' && editing) {
    state.links = v
    drawEditor()
    return
  }
  if (k === 'harmony') {
    setHarmony(v)
    return
  }
  if (k === 'photoAccent') {
    setPhotoAccent(v)
    return
  }
  save(k, v)

  if (k === 'recent' && !v) write('history', [])
  hideList()
  home()
  if (k === 'art') refreshPalette()
  if (k === 'language') settings(section)
  else if (k === 'mode') sections()
  else if (control?.matches('.switch')) {
    syncSwitch(control, v, icon(v ? 'check' : 'close'))
  } else if (control?.closest('.segments')) {
    syncConnected(control.parentElement.children, v, icon('check'))
  } else if (panel.open) sections()
  if (['weather', 'unit', 'language'].includes(k)) loadWeather()
}

export { revealSettingsTab, sections, settings, update }
