import { heading, show } from '../ui/dialogs.js'
import { toast } from '../ui/notifications.js'
import { icon, t } from '../core/preferences.js'
import { drawEditor, editing, hideItem, persistWidgetChange } from '../layout/editor.js'
import { filePicker, groupSurface, showFileName } from '../../mini-material3/index.js'
import { $, esc, focusQuietly } from '../../mini-material3/dom.js'
import { createWidget, endpointFor, maxRecipeBytes, parseWidget, widgetDataOrigins } from '../../widget-api/index.js'
import { invalidateWidget } from './cards.js'
import { approvalFor, findWidget, installWidget, removeWidget, setApproval } from './store.js'

const importIcon = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M5 20h14v-2H5v2zm2-9 1.4 1.4L11 9.8V16h2V9.8l2.6 2.6L17 11l-5-5-5 5z"/></svg>'
const action = (kind, text, id = '', cls = 'pill', glyph = '') =>
  `<button type="button" class="${cls}" data-widget-action="${kind}" data-widget-id="${esc(id)}">${glyph ? icon(glyph) : ''}<span>${esc(t(text))}</span></button>`
let pendingApproval = null
let invoker

function showRecipeForm(edit = null) {
  pendingApproval = null
  show(heading(edit ? 'widgetEdit' : 'widgetManage') + `<div class="widget-manager">
    ${edit ? `<p class="widget-context-title">${esc(edit.title)}</p>` : `<p>${esc(t('widgetHelp'))}</p>`}
    <form id="widgetForm" novalidate><label for="widgetRecipe">${esc(t(edit ? 'widgetEditRecipe' : 'widgetRecipe'))}</label>
    <textarea id="widgetRecipe" maxlength="${maxRecipeBytes}" autocapitalize="off" spellcheck="false" placeholder="{ &quot;version&quot;: 1, … }"></textarea>
    ${filePicker({ id: 'widgetFile', label: t('widgetLoadFile'), empty: t('widgetNoFile'), accept: '.json,application/json', icon: importIcon })}
    <div class="widget-actions">${action('preview', 'mdPreview')}${edit ? action('back', 'cancel', edit.id) : ''}
    <button class="pill filled" type="submit">${esc(t(edit ? 'save' : 'widgetInstall'))}</button></div>
    <p class="widget-feedback" role="status"></p><div class="widget-preview"></div></form></div>`)
  const form = $('#widgetForm'), field = $('#widgetRecipe'), picker = $('#widgetFile')
  const feedback = form.querySelector('.widget-feedback')
  const preview = form.querySelector('.widget-preview')
  let generation = 0, blocked = false
  if (edit) field.value = JSON.stringify(edit, null, 2)
  const message = (key, invalid = null) => {
    feedback.textContent = t(key)
    field.removeAttribute('aria-invalid')
    picker.removeAttribute('aria-invalid')
    invalid?.setAttribute('aria-invalid', 'true')
  }
  const setBlocked = active => {
    blocked = active
    for (const button of form.querySelectorAll('[data-widget-action="preview"],button[type="submit"]')) button.disabled = active
  }
  field.oninput = () => {
    generation++
    setBlocked(false)
    showFileName(picker, t('widgetNoFile'))
    preview.replaceChildren()
    message('')
  }
  picker.onchange = async () => {
    const file = picker.files?.[0]
    if (!file) return
    const token = ++generation
    const current = () => token === generation && form.isConnected && $('#modal').open
    // Let users reselect the same file and don't submit an older draft as this file.
    picker.value = ''
    setBlocked(true)
    preview.replaceChildren()
    showFileName(picker, file.name)
    if (file.size > maxRecipeBytes) { message('widgetFileTooLarge', picker); return }
    message('widgetFileReading')
    try {
      const contents = await file.text()
      if (!current()) return
      field.value = contents
      setBlocked(false)
      message('widgetFileLoaded')
    } catch {
      if (current()) message('widgetFileUnreadable', picker)
    }
  }
  form.onclick = event => {
    const kind = event.target.closest('[data-widget-action]')?.dataset.widgetAction
    if (kind === 'preview' && !blocked) {
      try {
        const recipe = parseWidget(field.value)
        preview.replaceChildren(createWidget(recipe))
        message('widgetPreviewed')
      } catch (error) { message(error.code || 'widgetBadSchema', field) }
    }
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (blocked || !editing) return
    try {
      // Installation and replacement still never grant network access.
      installWidget(field.value, edit?.id ?? null, persistWidgetChange)
      drawEditor()
      if (edit) {
        $('#modal').close()
        toast('widgetUpdated')
      } else {
        generation++
        form.reset()
        showFileName(picker, t('widgetNoFile'))
        preview.replaceChildren()
        message('widgetInstalled')
      }
    } catch (error) {
      message(error.code || (['widgetDuplicate', 'widgetLimit', 'widgetIdChanged'].includes(error.message) ? error.message : 'widgetBadSchema'), field)
    }
  }
}
function showOptions(widget) {
  pendingApproval = null
  const id = widget.id, row = 'widget-context-action'
  show(heading('widgetOptions') + `<div class="widget-manager"><p class="widget-context-title">${esc(widget.title)}</p>
    <div class="widget-context-actions">
    ${action('edit', 'widgetEdit', id, row, 'edit')}
    ${widget.source ? action('network', 'widgetInternet', id, row, 'public') : ''}
    ${action('hide', 'widgetHide', id, row, 'visibility_off')}
    ${action('remove', 'widgetRemove', id, row, 'delete')}
    </div></div>`)
  groupSurface($('.widget-context-actions'))
}
function showAccess(widget) {
  const endpoint = endpointFor(widget.source)
  const approved = Boolean(approvalFor(widget))
  pendingApproval = approved ? null : JSON.stringify(widget)
  show(heading('widgetInternet') + `<div class="widget-manager"><p class="widget-context-title">${esc(widget.title)}</p>
    <p>${esc(t(approved ? 'widgetAccessOn' : 'widgetApprovalHelp'))}</p>
    <p class="widget-endpoint"><code>${esc(endpoint)}</code></p>
    <details><summary>${esc(t('widgetSupportedHosts'))}</summary><ul>${widgetDataOrigins.map(origin => `<li>${esc(origin)}</li>`).join('')}</ul></details>
    <div class="widget-actions">${action('back', 'cancel', widget.id)}${action(approved ? 'revoke' : 'allow', approved ? 'widgetRevoke' : 'widgetAllow', widget.id, 'pill filled')}</div></div>`)
}
function confirmRemoval(widget) {
  pendingApproval = null
  show(heading('widgetRemove') + `<div class="widget-manager"><p>${esc(t('widgetRemoveHelp'))} <b>${esc(widget.title)}</b></p>
    <div class="widget-actions">${action('back', 'cancel', widget.id)}${action('delete', 'widgetRemove', widget.id, 'pill filled')}</div></div>`)
}

function initWidgetManager() {
  const modal = $('#modal')
  modal.addEventListener('close', () => {
    if (modal.open) return
    const opener = invoker
    invoker = null
    pendingApproval = null
    if (editing && opener) focusQuietly(opener.isConnected && !opener.closest('[hidden]') ? opener : $('#tray [data-widget-manage]'))
  })
  document.addEventListener('click', event => {
    if (!editing) return
    const add = event.target.closest('#tray [data-widget-manage]')
    if (add) {
      invoker = add
      focusQuietly(add)
      showRecipeForm()
      return
    }
    const options = event.target.closest('#widgets .custom-widget [data-widget-card-options]')
    if (options) {
      const widget = findWidget(options.closest('article').id)
      if (!widget) return
      invoker = options
      focusQuietly(options)
      showOptions(widget)
      return
    }
    const button = event.target.closest('#modal[open] [data-widget-action]')
    if (!button) return
    const widget = findWidget(button.dataset.widgetId)
    if (!widget) return
    switch (button.dataset.widgetAction) {
      case 'back': showOptions(widget); break
      case 'edit': showRecipeForm(widget); break
      case 'hide':
        hideItem(widget.id)
        modal.close()
        break
      case 'remove': confirmRemoval(widget); break
      case 'delete':
        removeWidget(widget.id, persistWidgetChange)
        drawEditor()
        modal.close()
        toast('widgetRemoved')
        break
      case 'network': if (widget.source) showAccess(widget); break
      case 'revoke':
      case 'allow':
        if (!widget.source) return
        const allow = button.dataset.widgetAction === 'allow'
        // An update in another tab must not silently change the approved endpoint.
        if (allow && (pendingApproval !== JSON.stringify(widget) || $('.widget-endpoint code')?.textContent !== endpointFor(widget.source))) {
          showOptions(widget)
          return
        }
        setApproval(widget, allow)
        invalidateWidget(widget.id)
        drawEditor()
        showOptions(widget)
        break
    }
  })
}
export { initWidgetManager }
