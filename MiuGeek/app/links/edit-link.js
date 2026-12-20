import { state, t } from "../core/preferences.js"
import { manageFolder } from "./folders.js"
import { linkName } from "./shortcuts.js"
import { guardShortcutDialog } from "./shortcut-dialog.js"
import { address } from "../search/omnibox.js"
import { modal } from "../settings/preferences-panel.js"
import { update } from "../settings/sections.js"
import { btn, heading, show } from "../ui/dialogs.js"
import { $, esc } from "../../mini-material3/dom.js"

function editLink(i = -1) {
  const x = state.links[i]
  if (i !== -1 && !x) return
  if (x?.items) return manageFolder(i)
  show(
    heading(x ? 'edit' : 'addLink') +
      `<form id="editor"><label>${t('name')}<input id="linkName" required maxlength="50" value="${x ? esc(linkName(x)) : ''}"></label><label>URL<input id="url" required maxlength="2048" inputmode="url" placeholder="https://" value="${x ? esc(x.url) : ''}"></label><div class="head">${x ? btn('delete', 'delete', 'delete') : '<span></span>'}<button class="pill filled">${t('save')}</button></div></form>`,
  )
  const form = $('#editor'), current = guardShortcutDialog(form)
  $('#url').oninput = (e) => e.target.setCustomValidity('')
  if (x) form.querySelector('[data-do=delete]').onclick = () => {
    if (!current()) return
    state.links.splice(i, 1)
    update('links', state.links)
    modal.close()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!current()) return
    const url = address($('#url').value.trim()),
      name = $('#linkName').value.trim()
    if (!url) {
      $('#url').setCustomValidity(t('invalid'))
      return $('#url').reportValidity()
    }
    if (!name) {
      $('#linkName').value = ''
      return $('#linkName').reportValidity()
    }
    const item = { url, name }
    if (x?.key && x.url === url) item.key = x.key
    if (x) state.links[i] = item
    else state.links.push(item)
    update('links', state.links)
    modal.close()
  }
}

export { editLink }
