import { icon, t } from "../core/preferences.js"
import { edges, resizeRails } from "../layout/overflow.js"
import { $, esc, iconButton, openDialog } from "../../mini-material3/dom.js"

const btn = (action, sym, key, cls = '') => iconButton(action, icon(sym), t(key), cls)
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
function show(html) {
  const m = $('#modal')
  openDialog(m, html)
  const grid = m.querySelector('.folderGrid')
  if (grid) {
    resizeRails.observe(grid)
    edges(grid)
  }

}
const heading = (k, title = t(k)) => `<div class="head"><h2 data-dialog-title="${esc(k)}">${esc(title)}</h2>${btn('close', 'close', 'close')}</div>`

export { btn, cap, heading, show }
