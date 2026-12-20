import { ext, icon, lang, read, root, state, write } from "../core/preferences.js"
import { linkName } from "../links/shortcuts.js"
import { btn } from "../ui/dialogs.js"
import { $, esc } from "../../mini-material3/dom.js"

let q
let list
let abort
let delay
let active
let items = []
let typed = ''
function hideList() {
  clearTimeout(delay)
  abort?.abort()
  list.hidden = true
  active = -1
  items = []
  q.setAttribute('aria-expanded', 'false')
  q.removeAttribute('aria-activedescendant')
}
function fitList() {
  if (!list.hidden) {
    const available =
      (visualViewport?.height || innerHeight) +
      (visualViewport?.offsetTop || 0) -
      $('#finder').getBoundingClientRect().bottom -
      20
    list.style.setProperty('--suggestSpace', Math.max(120, available) + 'px')
  }
}
function suggestionLabel(text) {
  const prefix = typed.trim()
  if (!prefix || !text.toLowerCase().startsWith(prefix.toLowerCase())) return esc(text)
  return esc(text.slice(0, prefix.length)) + '<b>' + esc(text.slice(prefix.length)) + '</b>'
}
function display(matches) {
  const used = new Set()
  items = matches
    .filter((m) => {
      const key = m.url || m.value.trim().toLowerCase()
      if (used.has(key)) return false
      used.add(key)
      return true
    })
    .slice(0, 7)
  active = -1
  list.hidden = !items.length
  fitList()
  q.setAttribute('aria-expanded', !list.hidden)
  q.removeAttribute('aria-activedescendant')
  list.innerHTML = items
    .map(
      ({ value, type }, i) =>
        `<div role="option" id="s${i}" aria-selected="false" data-use="${i}">${icon(type)}<span>${suggestionLabel(value)}</span>${btn('fill', 'north_west', 'fill')}</div>`,
    )
    .join('')
}
function complete() {
  hideList()
  typed = q.value
  $('#clear').hidden = !typed
  const s = typed.trim(),
    term = s.toLowerCase(),
    matches = []
  if (!s && !state.recent) return
  if (state.recent)
    for (const v of read('history', []))
      if (v.toLowerCase().includes(term)) matches.push({ value: v, type: 'history' })
  if (s)
    for (const x of state.links.flatMap((x) => x.items || [x]))
      if ((linkName(x) + ' ' + x.url).toLowerCase().includes(term))
        matches.push({ value: linkName(x), url: x.url, type: 'public' })
  display(matches.slice(0, 5))
  if (!ext || !state.suggestions || !s || s.length > 140 || address(s) || /[\/@\\:]/.test(s)) return
  const ctrl = (abort = new AbortController())
  delay = setTimeout(async () => {
    try {
      const duck = state.engine === 'DuckDuckGo'
      const resp = await fetch(
        duck
          ? 'https://duckduckgo.com/ac/?' + new URLSearchParams({ q: s, type: 'list' })
          : 'https://suggestqueries.google.com/complete/search?' +
              new URLSearchParams({ client: 'firefox', hl: lang, ie: 'utf-8', oe: 'utf-8', q: s }),
        { signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(3500)]), credentials: 'omit' },
      )
      if (!resp.ok) return
      const data = await resp.json()
      const result = Array.isArray(data?.[1])
        ? data[1]
        : duck && Array.isArray(data)
          ? data.map((x) => x?.phrase)
          : []
      if (ctrl.signal.aborted || active >= 0 || !Array.isArray(result)) return
      const merged = matches.slice(0, 2)
      for (const v of result)
        if (typeof v === 'string' && !merged.some((m) => m.value === v))
          merged.push({ value: v, type: 'search' })
      if (merged.length) display(merged)
    } catch {}
  }, 145)
}
function address(s) {
  try {
    if (
      /\s/.test(s) ||
      (!/^https?:\/\//i.test(s) && !/^([\p{L}\d-]+\.)+[\p{L}\d-]{2,}([:/?#]|$)|^localhost([:/]|$)/iu.test(s))
    )
      return
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s)
    if (!u.username && !u.password && /^https?:$/.test(u.protocol)) return u.href
  } catch {}
}
function go(m) {
  const v = (m?.value ?? q.value).trim()
  if (!v) return q.focus()
  let dest = m?.url || address(v)
  if (!dest) {
    if (state.recent) write('history', [v, ...read('history', []).filter((x) => x !== v)].slice(0, 20))
    dest =
      state.engine === 'DuckDuckGo'
        ? 'https://duckduckgo.com/?' + new URLSearchParams({ q: v })
        : 'https://www.google.com/search?' + new URLSearchParams({ q: v, hl: lang })
  }
  q.value = v
  $('#clear').hidden = false
  hideList()
  if (state.newTab) window.open(dest, '_blank', 'noopener,noreferrer')
  else location.assign(dest)
}

function initOmnibox() {
  q = $('#q')
  list = $('#suggest')
  active = -1
  visualViewport?.addEventListener('resize', fitList)
  q.oninput = (e) => {
    if (!e.isComposing) complete()
    else hideList()
  }
  q.oncompositionend = complete
  q.onfocus = complete
  q.onclick = () => {
    if (list.hidden) complete()
  }
  q.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape') {
      if (!list.hidden) q.value = typed
      $('#clear').hidden = !q.value
      hideList()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!items.length) complete()
      if (!items.length) return
      active = ((active + (e.key === 'ArrowDown' ? 2 : 0) + items.length + 1) % (items.length + 1)) - 1
      for (const [i, el] of Array.from(list.children).entries()) el.setAttribute('aria-selected', i === active)
      q.value = items[active]?.value ?? typed
      $('#clear').hidden = !q.value
      if (active >= 0) {
        q.setAttribute('aria-activedescendant', 's' + active)
        // Follow the active option inside the list without scrolling the page.
        const row = list.children[active].getBoundingClientRect()
        const top = list.getBoundingClientRect().top + list.clientTop
        const bottom = top + list.clientHeight
        if (row.top < top) list.scrollTop += row.top - top
        else if (row.bottom > bottom) list.scrollTop += row.bottom - bottom
      } else q.removeAttribute('aria-activedescendant')
    }
  }
  $('#search').onsubmit = (e) => {
    e.preventDefault()
    go(items[active])
  }
  $('#clear').onclick = () => {
    q.value = ''
    q.focus()
    complete()
  }
  list.onclick = (e) => {
    const el = e.target.closest('[data-use]')
    if (!el) return
    const item = items[el.dataset.use]
    if (!item) return
    if (e.target.closest('button')) {
      q.value = item.value
      q.focus()
      complete()
    } else go(item)
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#finder')) hideList()
  })
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('#finder')) hideList()
  })
  document.addEventListener('keydown', (e) => {
    if (
      root.dataset.edit === 'true' ||
      $('dialog[open]') ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.target.matches('input,textarea,select')
    )
      return
    if (e.key === '/' && root.dataset.edit !== 'true') {
      e.preventDefault()
      q.focus()
    }
    if (e.key === 'Escape') hideList()
  })
}

export { address, complete, hideList, initOmnibox, q }
