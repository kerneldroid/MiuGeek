import { icon, state, t } from "../core/preferences.js"
import { drawEditor } from "../layout/editor.js"
import { shortcutIcon } from "./folder-tile.js"
import { guardShortcutDialog } from "./shortcut-dialog.js"
import { linkName, target } from "./shortcuts.js"
import { modal } from "../settings/preferences-panel.js"
import { update } from "../settings/sections.js"
import { heading, show } from "../ui/dialogs.js"
import { $, esc } from "../../mini-material3/dom.js"

function openFolder(i) {
  const f = state.links[i]
  if (!f?.items) return
  show(
    heading('folder', f.name) +
      `<div class="folderGrid">${f.items.map((x) => `<a href="${esc(x.url)}"${target()}>${shortcutIcon(x)}<b>${esc(linkName(x))}</b></a>`).join('')}</div><button class="pill" data-do="manageFolder" data-index="${i}">${icon('edit')}${t('editFolder')}</button>`,
  )
}
// Grouping preserves the target's location, name and existing members.
function joinLinks(i, j) {
  const a = state.links[i],
    b = state.links[j]
  if (!a || !b || i === j) return
  const combined = {
    name: b.items ? b.name : a.items ? a.name : t('folder'),
    items: [...(b.items || [b]), ...(a.items || [a])],
  }
  state.links = state.links.flatMap((x, n) => (n === i ? [] : n === j ? [combined] : [x]))
  drawEditor()
}
function manageFolder(i = -1) {
  const f = state.links[i],
    pool = [...(f?.items || []), ...state.links.filter((x) => !x.items)]
  const chosen = new Set(f?.items || [])
  show(
    heading(f ? 'editFolder' : 'makeFolder') +
      `<form id="folderForm"><input aria-label="${t('name')}" required maxlength="40" id="folderName" value="${esc(f?.name || t('folder'))}"><p>${t('pickLinks')}</p><div class="folderGrid">${pool.map((x, n) => `<button type="button" aria-pressed="${chosen.has(x)}" data-n="${n}">${icon('check')}${shortcutIcon(x)}<b>${esc(linkName(x))}</b></button>`).join('')}</div><div class="head">${f ? `<button type="button" id="unpack">${t('unpack')}</button>` : '<span></span>'}<button class="pill filled" id="keepFolder">${t('save')}</button></div></form>`,
  )
  const name = $('#folderName'), form = $('#folderForm'), current = guardShortcutDialog(form)
  const check = () => ($('#keepFolder').disabled = chosen.size < 2 || !name.value.trim())
  name.oninput = check
  check()
  for (const b of document.querySelectorAll('#folderForm [data-n]'))
    b.onclick = () => {
      const x = pool[+b.dataset.n]
      if (chosen.has(x)) chosen.delete(x)
      else chosen.add(x)
      b.setAttribute('aria-pressed', chosen.has(x))
      check()
    }
  function done() {
    modal.close()
    update('links', state.links)
  }
  if (f)
    $('#unpack').onclick = () => {
      if (!current()) return
      state.links.splice(i, 1, ...f.items)
      done()
    }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (chosen.size < 2 || !name.value.trim() || !current()) return
    const folder = { name: name.value.trim(), items: [...chosen] }
    const ix = f ? i : state.links.findIndex((x) => chosen.has(x))
    const result = []
    state.links.forEach((x, n) => {
      if (n === ix) result.push(folder, ...(f?.items || []).filter((y) => !chosen.has(y)))
      if (x !== f && !chosen.has(x)) result.push(x)
    })
    state.links = result
    done()
  }
}

export { joinLinks, manageFolder, openFolder }
