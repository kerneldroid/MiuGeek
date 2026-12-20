import { icon, label, locale, state, t } from "./core/preferences.js"
import { mountCustomWidgets } from "./custom-widgets/cards.js"
import { syncHackerNews } from "./hacker-news/widget.js"
import { githubCard } from "./github/feed.js"
import { links } from "./links/shortcuts.js"
import { notesCard } from "./notes/editor.js"
import { toolbar } from "./photos/scene.js"
import { syncEngineTrigger } from "./search/providers.js"
import { applyTheme } from "./theme/palette.js"
import { themeQuery } from "./theme/shapes.js"
import { renderFocus, renderScene, tick } from "./widgets/clock.js"
import { $ } from "../mini-material3/dom.js"

function home() {
  locale()
  links()
  applyTheme()
  renderScene()
  toolbar()
  syncEngineTrigger()
  for (const [id, k] of [
    ['go', 'search'],
    ['clear', 'close'],
  ]) {
    const b = $('#' + id)
    b.innerHTML = icon(k) + (id === 'go' ? icon('arrow_forward') : '')
    label(b, k)
  }
  renderFocus()
  tick()
  notesCard()
  arrange()
}
function arrange() {
  mountCustomWidgets()
  const board = $('#widgets')
  let next = board.firstElementChild
  let visible = 0
  // Keep already ordered cards in place, including their focus and live content.
  for (const id of state.order) {
    const el = document.getElementById(id)
    if (el === next) next = el.nextElementSibling
    else board.insertBefore(el, next)
    const show = Boolean(state[id])
    if (el.hidden === show) el.hidden = !show
    if (show) visible++
  }
  if (board.dataset.count !== String(visible)) board.dataset.count = visible
  githubCard()
  syncHackerNews()
}

function initHome() {
  home()
  themeQuery.onchange = () => {
    applyTheme()
    renderScene()
  }
}

export { arrange, home, initHome }
