import { icon, label, lang, loc, read, root, state, t, write } from "../core/preferences.js"
import { decorate } from "../layout/editor.js"
import { paintScene } from "../photos/scene.js"
import { shapeSVG } from "../theme/shapes.js"
import { btn, cap, heading, show } from "../ui/dialogs.js"
import { toast } from "../ui/notifications.js"
import { progressLine } from "./focus-progress.js"
import { $ } from "../../mini-material3/dom.js"

let timer
let dateKey = ''
let clockId
const pad = (x) => String(x).padStart(2, '0')
const fmt = (date, o) => date.toLocaleDateString(lang, o)
function renderScene() {
  const hero = $('#hero')
  hero.hidden = !state.art && !state.clock
  $('#art').hidden = !state.art
  $('.timeblock').hidden = !state.clock
  paintScene()
  root.dataset.seconds = state.seconds
}
function renderCalendar(d = new Date(), full = false) {
  const first = loc === 0 || loc === 3 ? 0 : 1,
    today = new Date().toDateString(),
    month = d.getMonth()
  let begin = new Date(d)
  if (full) begin.setDate(1)
  const lead = (begin.getDay() + 7 - first) % 7
  begin.setDate(begin.getDate() - lead)
  const slots = full ? 7 * Math.ceil((lead + new Date(d.getFullYear(), month + 1, 0).getDate()) / 7) : 7
  const header = fmt(d, { month: 'long', year: 'numeric' })
  const grid = Array.from({ length: slots }, (_, i) => {
    const a = new Date(begin)
    a.setDate(a.getDate() + i)
    if (full && a.getMonth() !== month) return '<span></span>'
    const current = a.toDateString() === today
    return `<span class="${current ? 'current' : ''}">${current ? shapeSVG(1) : ''}${a.getDate()}</span>`
  }).join('')
  const weekday = new Intl.DateTimeFormat(lang, { weekday: loc < 2 ? 'short' : 'narrow' })
  const week = Array.from({ length: 7 }, (_, i) => {
    const a = new Date(begin)
    a.setDate(a.getDate() + i)
    return '<small>' + cap(weekday.format(a)) + '</small>'
  }).join('')
  const body = `<div class="week">${week + grid}</div>`
  if (!full)
    $('#calendar').innerHTML =
      `<button class="wide" data-do="month" aria-label="${t('calendar')}"><div class="tit">${icon('calendar_month')}${cap(header)}${icon('arrow_outward')}</div>${body}</button>`
  else
    show(
      heading('calendar') +
        `<div class="month" data-date="${+d}"><div class="head">${btn('prev', 'chevron_left', 'prev')}${cap(header)}${btn('next', 'chevron_right', 'next')}</div>${body}<button class="pill" data-do="month">${t('today')}</button></div>`,
    )
}
function renderFocus() {
  $('#focus').innerHTML =
    `<div class="tit">${icon('timer')}<button type="button" class="timeOptions" data-do="duration">${t('focus')}${icon('keyboard_arrow_down')}</button></div>
    <div class="timeRow"><div class="focusReadout"><span id="digits"></span></div>
      <div class="focusActions"><button type="button" id="play" data-do="play"></button>${btn('reset', 'replay', 'reset', 'focusReset')}</div>
    </div><div class="wave" aria-hidden="true"><svg height="10"><path id="rail"/><path id="wave"/><path/></svg></div>`
}
function tick() {
  clearTimeout(clockId)
  const d = new Date(),
    hr = d.getHours(),
    key = lang + d.toDateString(),
    sec = state.seconds ? ':' + pad(d.getSeconds()) : ''
  const time = pad(state.hours ? hr : hr % 12 || 12) + ':' + pad(d.getMinutes()) + sec
  if ($('time').textContent !== time) $('time').textContent = time
  $('#clock small').textContent = state.hours ? '' : hr >= 12 ? 'PM' : 'AM'
  if (key !== dateKey) {
    dateKey = key
    $('#today').textContent = cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))
    renderCalendar()
    if (root.dataset.edit === 'true') decorate($('#calendar'))
  }
  if (timer?.end && timer.end <= Date.now()) {
    timer = { left: 0 }
    write('timer', timer)
    toast('done')
  }
  const seconds = timer?.end
    ? Math.ceil((timer.end - Date.now()) / 1000)
    : (timer?.left ?? state.minutes * 60)
  const text = pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)
  if ($('#digits').textContent !== text) $('#digits').textContent = text
  const play = $('#play'),
    action = timer?.end ? 'pause' : 'start'
  if (play.title !== t(action)) {
    label(play, action)
    play.innerHTML = shapeSVG(2) + icon(timer?.end ? 'pause' : 'play_arrow')
  }
  progressLine()
  const period = timer?.end || state.seconds ? 1000 : 60000
  if (!document.hidden) {
    const now = Date.now(),
      toBoundary = period - (now % period) + 8
    const toTimer = timer?.end ? Math.max(25, ((timer.end - now) % 1000) + 8) : Infinity
    clockId = setTimeout(tick, Math.min(toBoundary, toTimer))
  }
}
function reloadTimer() { timer = read('timer', null) }
function timerAction(a) {
  timer =
    a === 'reset'
      ? null
      : timer?.end
        ? {
            ms: Math.max(0, timer.end - Date.now()),
            left: Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)),
          }
        : { end: Date.now() + (timer?.ms || (timer?.left || state.minutes * 60) * 1000) }
  write('timer', timer)
  tick()
}

function initClock() {
  reloadTimer()
}

export { fmt, initClock, reloadTimer, renderCalendar, renderFocus, renderScene, tick, timer, timerAction }
