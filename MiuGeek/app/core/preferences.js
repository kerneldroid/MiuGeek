import { locales, words } from "../i18n/messages.js"
import { toast } from "../ui/notifications.js"
import { glyph } from "../../assets/icons.js"
import { cleanWidgets } from "../custom-widgets/store.js"
import { normalizeStoredPreferences, shapeIndex } from "./persisted-preferences.js"

let root
const icon = (name) => `<i aria-hidden="true">${glyph[name] || ''}</i>`
let ext
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('mg.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, v) => {
  try {
    localStorage.setItem('mg.' + key, JSON.stringify(v))
    return true
  } catch {
    toast?.('blocked')
    return false
  }
}

let defaults
function loadPreferences() {
  const saved = read('state', {})
  return normalizeStoredPreferences(defaults, saved, cleanWidgets(saved?.customWidgets))
}
let state
let loc
let lang
function replacePreferences(next) { state = next }
function locale() {
  const l = state.language === 'auto' ? navigator.language : state.language
  loc = /^ru/i.test(l) ? 1 : /^zh/i.test(l) ? (/TW|HK|MO|Hant/i.test(l) ? 3 : 2) : 0
  lang = locales[loc]
  root.lang = lang
  document.title = words.tab.split('|')[loc]
}
const t = (k) => {
  const value = (Object.hasOwn(words, k) ? words[k].split('|')[loc] : undefined) ?? k
  return ['shortPrompt', 'prompt', 'suggestions', 'send', 'localOnly'].includes(k)
    ? value.replaceAll('Google', state.engine)
    : value
}
function save(key, v) {
  state[key] = v
  write('state', state)
}
const label = (e, k) => {
  e.title = t(k)
  e.setAttribute('aria-label', t(k))
}

function initPreferences() {
  root = document.documentElement
  ext = ['chrome-extension:', 'moz-extension:'].includes(location.protocol)
  const startLinks = [
    ['Gmail', 'mail.google.com'],
    ['YouTube', 'www.youtube.com'],
    ['maps', 'maps.google.com'],
    ['drive', 'drive.google.com'],
    ['GitHub', 'github.com'],
    ['translate', 'translate.google.com'],
    ['Reddit', 'www.reddit.com'],
  ].map(([key, url]) => ({ key, url: 'https://' + url + '/' }))
  defaults = {
    language: 'auto',
    mode: 'auto',
    layout: 'auto',
    motion: true,
    fonts: true,
    glass: false,
    siteIcons: true,
    color: '#006c62',
    harmony: 'expressive',
    shape: 0,
    pinned: null,
    tint: 78,
    photoAccent: false,
    wallpaper: false,
    art: true,
    source: 'commons',
    nasaClips: false,
    nasaMode: 'collection',
    quality: 'fine',
    disk: true,
    prefetch: true,
    epoch: 0,
    clock: true,
    hours: true,
    seconds: false,
    shortcuts: true,
    links: startLinks,
    weather: true,
    calendar: true,
    focus: true,
    notes: false,
    github: false,
    hackerNews: false,
    hnMode: 'top',
    repo: '',
    feed: 'activity',
    engine: 'Google',
    order: ['weather', 'calendar', 'focus', 'notes', 'github', 'hackerNews'],
    minutes: 25,
    unit: 'C',
    city: { lat: 52.52, lon: 13.41, name: ['Berlin', 'Берлин', '柏林', '柏林'] },
    suggestions: ext,
    recent: !ext,
    newTab: false,
  }
  state = loadPreferences()
  locale()
}

export { ext, icon, initPreferences, label, lang, loadPreferences, loc, locale, read, replacePreferences, root, save, shapeIndex, state, t, write }
