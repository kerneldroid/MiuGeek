import { icon, lang, replacePreferences, root, state, t, write } from "../core/preferences.js"
import { widgetTitle } from "../custom-widgets/store.js"
import { arrange, home } from "../home.js"
import { transitionLayout } from "./transition.js"
import { suppressDragMenu } from "./drag-menu.js"
import { joinLinks } from "../links/folders.js"
import { linkName, links } from "../links/shortcuts.js"
import { hideList } from "../search/omnibox.js"
import { motionOK } from "../theme/shapes.js"
import { btn } from "../ui/dialogs.js"
import { loadWeather } from "../weather/forecast.js"
import { $, esc, focusQuietly } from "../../mini-material3/dom.js"

let editing = false,
  original,
  selected = null,
  drag = null,
  autoScroll = 0
let bar
let tray
let trayPair, shortcutVisibility, widgetAdd
const tiles = (kind) =>
  [...document.querySelectorAll('[data-kind="' + kind + '"]')].filter((el) => !el.hidden)
function beginEdit() {
  if (editing) return
  hideList()
  original = structuredClone(state)
  editing = true
  $('#finder').inert = true
  root.dataset.edit = true
  $('#controls').hidden = true
  bar.hidden = false
  tray.hidden = false
  bar.innerHTML = `<div class="head">${btn('cancel', 'close', 'cancel')}<strong>${t('arrange')}</strong><button class="pill filled" data-do="finish">${icon('check')}${t('finish')}</button></div><p>${t('hint')} · ${t('groupHint')}</p>`
  drawEditor()
  window.scrollTo(0, 0)
  bar.querySelector('button').focus({ preventScroll: true })
}
function finishEdit(commit) {
  clearDrag()
  editing = false
  selected = null
  root.dataset.edit = false
  $('#finder').inert = false
  if (commit) write('state', state)
  else replacePreferences(original)
  original = null
  for (const el of document.querySelectorAll('.handle,.hideTile,.editLink,.widget-card-options')) el.remove()
  document.querySelectorAll('[data-kind]').forEach((el) => {
    delete el.dataset.kind
    delete el.dataset.tile
    el.classList.remove('chosen', 'target')
  })
  for (const el of document.querySelectorAll('article > *')) el.inert = false
  bar.hidden = tray.hidden = true
  bar.replaceChildren()
  tray.replaceChildren()
  $('#controls').hidden = false
  home()
  loadWeather()
  window.scrollTo(0, 0)
  $('#controls [data-do=editMode]').focus({ preventScroll: true })
}
// Installing/removing a recipe is an explicit action, independent of whether
// the surrounding arrange session is saved. Keep the baseline order and
// visibility, and persist only this widget's membership plus recipe catalog.
function persistWidgetChange(id) {
  if (!editing) {
    write('state', state)
    return
  }
  original.customWidgets = structuredClone(state.customWidgets)
  if (state.customWidgets.some(widget => widget.id === id)) {
    if (!original.order.includes(id)) {
      original.order.push(id)
      original[id] = true
    }
  } else {
    original.order = original.order.filter(key => key !== id)
    delete original[id]
  }
  write('state', original)
}
function decorate(el) {
  const id = el.id
  const customTitle = widgetTitle(id)
  el.dataset.kind = 'widget'
  el.dataset.tile = id
  if (customTitle) {
    const header = $('.custom-widget-head', el)
    let handle = $('.widget-card-handle', header)
    let options = $('.widget-card-options', header)
    if (!handle || !options) {
      header.insertAdjacentHTML('afterbegin', `<button type="button" class="handle widget-card-handle">${icon('drag_indicator')}</button>`)
      header.insertAdjacentHTML('beforeend', `<button type="button" class="widget-card-options" data-widget-card-options aria-haspopup="dialog">${icon('more_horiz')}</button>`)
      handle = header.firstElementChild
      options = header.lastElementChild
    }
    const moveLabel = t('move') + ' · ' + customTitle
    const optionsLabel = t('widgetOptions') + ' · ' + customTitle
    handle.setAttribute('aria-label', moveLabel)
    handle.title = moveLabel
    options.setAttribute('aria-label', optionsLabel)
    options.title = optionsLabel
    return
  }
  const title = esc(t(id))
  el.querySelectorAll('.handle,.hideTile').forEach((x) => x.remove())
  for (const item of el.children) item.inert = true
  el.insertAdjacentHTML(
    'beforeend',
    `<button type="button" class="handle" data-label="${title}" aria-label="${t('move')} · ${title}">${icon('drag_indicator')}</button><button type="button" class="hideTile" data-do="hideItem" data-key="${id}" aria-label="${t('hide')} · ${title}">${icon('remove')}</button>`,
  )
}
function drawEditor() {
  selected = null
  links()
  arrange()
  for (const el of $('#widgets').children) {
    el.classList.remove('chosen', 'target')
    decorate(el)
  }
  for (const a of $('#shortcuts').querySelectorAll('a,[data-do=folder]')) {
    const box = document.createElement('div'),
      i = a.dataset.index
    box.dataset.kind = 'link'
    box.dataset.tile = i
    box.innerHTML = `<button type="button" class="handle" aria-label="${t('move')} · ${esc(linkName(state.links[i]))}">${a.innerHTML}</button><button type="button" class="editLink" data-do="editTile" data-index="${i}" aria-label="${t('edit')} · ${esc(linkName(state.links[i]))}">${icon('edit')}</button>`
    a.replaceWith(box)
  }
  drawEditTray()
}
function drawEditTray() {
  // Keep these actual buttons mounted across redraws so focus and their
  // left-to-right relationship survive a visibility toggle or a wrapped tray.
  if (trayPair.parentNode !== tray) tray.prepend(trayPair)
  shortcutVisibility.dataset.do = state.shortcuts ? 'hideItem' : 'restore'
  shortcutVisibility.setAttribute('aria-pressed', String(state.shortcuts))
  shortcutVisibility.innerHTML = icon(state.shortcuts ? 'visibility_off' : 'add') + esc(t('shortcuts'))
  widgetAdd.setAttribute('aria-label', t('widgetAdd'))
  widgetAdd.title = t('widgetAdd')
  for (const child of [...tray.children]) if (child !== trayPair) child.remove()
  const hidden = state.order.filter(k => !state[k])
  tray.insertAdjacentHTML('beforeend',
    (state.shortcuts && state.links.filter(x => !x.items).length >= 2
      ? `<button data-do="makeFolder">${icon('add')}${t('makeFolder')}</button>` : '') +
    hidden.map(k => `<button data-do="restore" data-key="${k}">${icon('add')}${esc(widgetTitle(k) || t(k))}</button>`).join(''))
}
function restoreItem(k) {
  state[k] = true
  if (k === 'weather') loadWeather()
  drawEditor()
}
function hideItem(k) {
  state[k] = false
  drawEditor()
}
// The overlay only describes the hit zones. It must not capture the pointer.
let dropHint
function dropSide(from, to, x) {
  if (!to || from === to) return null
  const r = to.getBoundingClientRect(),
    delta = x - (r.left + r.width / 2)
  const neutral = Math.max(4, Math.min(7, r.width * 0.08))
  return delta < -neutral ? 'join' : delta > neutral ? 'swap' : null
}
function showDropHint(from, to, side) {
  const rect = to.getBoundingClientRect(),
    center = rect.left + rect.width / 2
  const both = state.links[+from.dataset.tile]?.items && state.links[+to.dataset.tile]?.items
  const action = both ? 'combine' : 'folder'
  const key = lang + action
  if (dropHint.dataset.label !== key) {
    dropHint.dataset.label = key
    dropHint.firstElementChild.innerHTML =
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/></svg>' +
      t(action)
    dropHint.lastElementChild.innerHTML = icon('swap_vert') + t('swapLinks')
  }
  dropHint.hidden = false
  const mode = side || 'none'
  if (to.dataset.drop !== mode) to.dataset.drop = mode
  if (dropHint.dataset.side !== mode) dropHint.dataset.side = mode
  const left = Math.max(6, Math.min(innerWidth - dropHint.offsetWidth - 6, center - dropHint.offsetWidth / 2))
  const above = rect.top - dropHint.offsetHeight - 12
  const below = above < bar.getBoundingClientRect().bottom + 2
  const top = below ? rect.bottom + 10 : above
  dropHint.style.left = left + 'px'
  dropHint.style.top = top + 'px'
  dropHint.style.setProperty('--tip', center - left + 'px')
  dropHint.classList.toggle('below', below)
}
function tileAt(x, y) {
  const target = document.elementFromPoint(x, y)?.closest('[data-kind]')
  if (target && target.dataset.kind === drag.from.dataset.kind) return target
  return null
}
function clearDrag() {
  cancelAnimationFrame(autoScroll)
  if (!drag) return
  dropHint.hidden = true
  drag.to?.removeAttribute('data-drop')
  drag.ghost?.remove()
  drag.from.classList.remove('held')
  drag.to?.classList.remove('target')
  drag = null
}
function dragFrame() {
  if (!drag?.ghost) return
  const { x, y, ghost, from } = drag
  const edge = Math.max(66, bar.getBoundingClientRect().bottom + 10)
  const scroll =
    y < edge
      ? -Math.min(14, (edge - y) * 0.2)
      : y > innerHeight - 58
        ? Math.min(14, (y - innerHeight + 58) * 0.2)
        : 0
  if (scroll) window.scrollBy(0, scroll)
  ghost.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(-3deg) scale(.93)'
  const to = tileAt(x, y)
  if (to !== drag.to) {
    drag.to?.classList.remove('target')
    drag.to?.removeAttribute('data-drop')
    drag.to = to
    if (to !== from) to?.classList.add('target')
  }
  if (from.dataset.kind === 'link') {
    const mode = dropSide(from, to, x)
    if (to && to !== from) showDropHint(from, to, mode)
    else dropHint.hidden = true
    ghost.classList.toggle('overLink', !!to && to !== from)
  }
  autoScroll = requestAnimationFrame(dragFrame)
}
function tapTile(el) {
  if (selected && selected !== el && selected.dataset.kind === el.dataset.kind)
    return commitMove(selected, el)
  selected?.classList.remove('chosen')
  selected = selected === el ? null : el
  selected?.classList.add('chosen')
}
function commitMove(a, b) {
  if (!a || !b || a === b) return
  const kind = a.dataset.kind,
    first = a.dataset.tile,
    last = b.dataset.tile
  const before = tiles(kind).map((el) => el.getBoundingClientRect())
  const arr = kind === 'widget' ? state.order : state.links
  const i = kind === 'widget' ? arr.indexOf(first) : +first,
    j = kind === 'widget' ? arr.indexOf(last) : +last
  ;[arr[i], arr[j]] = [arr[j], arr[i]]
  const start = tiles(kind).indexOf(a),
    end = tiles(kind).indexOf(b)
  drawEditor()
  const after = tiles(kind)
  focusQuietly(after[end]?.querySelector('.handle'))
  if (motionOK())
    for (const [oldIndex, newIndex] of [
      [start, end],
      [end, start],
    ]) {
      const old = before[oldIndex],
        node = after[newIndex],
        box = node.getBoundingClientRect()
      node.animate(
        [{ transform: `translate(${old.left - box.left}px,${old.top - box.top}px)` }, { transform: 'none' }],
        { duration: 390, easing: root.style.getPropertyValue('--spatial') },
      )
    }
}

function initEditor() {
  bar = $('#editBar')
  tray = $('#tray')
  trayPair = document.createElement('div')
  trayPair.className = 'widget-editor-actions'
  trayPair.innerHTML = `<button type="button" data-key="shortcuts"></button><button type="button" class="widget-editor-add" data-widget-manage aria-haspopup="dialog">${icon('add')}</button>`
  shortcutVisibility = trayPair.firstElementChild
  widgetAdd = trayPair.lastElementChild
  dropHint = document.createElement('div')
  dropHint.id = 'dropHint'
  dropHint.hidden = true
  dropHint.setAttribute('role', 'status')
  dropHint.innerHTML = '<span></span><span></span>'
  document.body.append(dropHint)
  const blockNativeDragMenu = (event) => {
    if (suppressDragMenu(editing, event.target, drag?.from, document, event)) event.preventDefault()
  }
  window.addEventListener('contextmenu', blockNativeDragMenu, { capture: true })
  window.addEventListener('dragstart', blockNativeDragMenu, { capture: true })
  document.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest?.('.handle')
    if (!editing || drag || !handle || !e.isPrimary || e.button !== 0) return
    const from = handle.closest('[data-kind]')
    if (!from) return
    drag = {
      tapOnly: e.pointerType === 'touch' && from.dataset.kind === 'widget' &&
        !handle.classList.contains('widget-card-handle') && !e.target.closest('.handle i'),
      from,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      id: e.pointerId,
    }
    handle.setPointerCapture(e.pointerId)
  })
  document.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    drag.x = e.clientX
    drag.y = e.clientY
    if (!drag.tapOnly && !drag.ghost && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 7) {
      const node = drag.from,
        ghost = (drag.ghost = node.cloneNode(true))
      ghost.classList.remove('chosen')
      ghost.classList.add('ghost')
      ghost.inert = true
      ghost.style.width = node.offsetWidth + 'px'
      ghost.style.height = node.offsetHeight + 'px'
      ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
      if (ghost.id) {
        ghost.dataset.card = ghost.id
        ghost.removeAttribute('id')
      }
      const css = getComputedStyle(node)
      for (const k of [
        'backgroundColor',
        'color',
        'borderRadius',
        'padding',
        'display',
        'flexDirection',
        'alignItems',
        'justifyContent',
      ])
        ghost.style[k] = css[k]
      document.body.append(ghost)
      node.classList.add('held')
      dragFrame()
    }
  })
  document.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const { from, ghost } = drag,
      to = tileAt(e.clientX, e.clientY)
    const linkDrag = ghost && from.dataset.kind === 'link'
    const side = linkDrag ? dropSide(from, to, e.clientX) : null
    clearDrag()
    if (linkDrag) {
      if (!side) return
      if (side === 'join') {
        const i = +from.dataset.tile,
          j = +to.dataset.tile
        return transitionLayout(() => {
          if (editing) joinLinks(i, j)
        })
      }
    }
    if (ghost) commitMove(from, to)
    else tapTile(from)
  })
  window.addEventListener('pointercancel', clearDrag)
  window.addEventListener('blur', clearDrag)
  document.addEventListener('lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) clearDrag()
  })
  document.addEventListener('click', (e) => {
    if (editing && e.detail === 0 && e.target.closest('.handle')) tapTile(e.target.closest('[data-kind]'))
  })
  document.addEventListener('keydown', (e) => {
    if (!editing || $('dialog[open]')) return
    if (e.key === 'Escape') {
      if (drag) clearDrag()
      else transitionLayout(() => finishEdit(false))
      return
    }
    const el = e.target.closest('[data-kind]')
    if (!el || !e.target.closest('.handle')) return
    const items = tiles(el.dataset.kind),
      idx = items.indexOf(el)
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      commitMove(el, items[idx + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1)])
    }
  })
}

export { beginEdit, decorate, drawEditor, editing, finishEdit, hideItem, initEditor, persistWidgetChange, restoreItem }
