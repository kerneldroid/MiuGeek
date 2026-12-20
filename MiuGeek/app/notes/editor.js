import { connectedGroup, syncConnected } from '../../mini-material3/index.js'
import { icon, read, t, write } from "../core/preferences.js"
import { editing } from "../layout/editor.js"
import { noteDraftStatus } from "./draft.js"
import { markdown } from "./markdown.js"
import { modal } from "../settings/preferences-panel.js"
import { heading, show } from "../ui/dialogs.js"
import { $, esc, rememberFocus, restoreFocus } from "../../mini-material3/dom.js"

const editors = new WeakMap()
function noteValue() {
  const text = read('notes', '')
  return typeof text === 'string' ? text : ''
}
function changeTask(src, box) {
  const a = src.split('\n'),
    n = Number(box.dataset.line)
  if (!Number.isInteger(n) || n < 0 || !a[n]) return src
  a[n] = a[n].replace(/\[[ xX]\]/, box.checked ? '[x]' : '[ ]')
  return a.join('\n')
}
function notesCard() {
  const card = $('#notes'),
    value = noteValue()
  const { html, total, done } = markdown(value)
  const scroll = card.querySelector('.md')?.scrollTop || 0
  card.innerHTML = `<div class="toolHead"><div class="tit">${icon('edit_note')}${t('notes')}</div>
 ${total ? `<span class="taskCount"><span style="--progress:${(done / total) * 100}%"></span>${done}/${total}</span>` : ''}
 <button class="chipIcon" title="${t('mdEdit')}" aria-label="${t('mdEdit')}">${icon('edit')}</button></div>
 ${value.trim() ? '<div class="md" tabindex="0">' + html + '</div>' : '<button class="noteEmpty">' + icon('add') + t('mdNew') + '</button>'}`
  const view = card.querySelector('.md')
  if (view) view.scrollTop = scroll
  card.onclick = (e) => {
    if (!e.target.closest('a,label,input,.handle,.hideTile') && !editing) openNote()
  }
  card.onchange = (e) => {
    if (!e.target.matches('[data-line]')) return
    if (noteValue() === value) write('notes', changeTask(value, e.target))
    notesCard()
  }
}
function syncNote() {
  if (!editing) notesCard()
  if (modal.open) editors.get($('#noteInput'))?.()
}
function openNote() {
  const marks = [
    ['mdTitle', 'title'],
    ['mdBold', 'format_bold'],
    ['mdItalic', 'format_italic'],
    ['mdList', 'format_list_bulleted'],
    ['mdTask', 'checklist'],
    ['mdCode', 'code'],
    ['mdLink', 'link'],
  ]
  show(
    heading('notes') +
      `<div id="noteEditor">
 ${connectedGroup({ label: t('notes'), value: 'write', choices: [
    { id: 'writeMode', value: 'write', label: t('mdWrite') }, { id: 'readMode', value: 'read', label: t('mdPreview') }
  ] })}
 <div id="mdTools">${marks.map(([key, label]) => `<button data-mark="${key}" title="${t(key)}" aria-label="${t(key)}">${icon(label)}</button>`).join('')}</div>
 <textarea id="noteInput" maxlength="8000" aria-label="${t('notes')}" placeholder="${t('mdNew')}"></textarea>
 <div id="notePreview" class="md" hidden></div>
 <div id="noteWarning" hidden>${t('mdConflict')} <button class="pill">${t('save')}</button></div>
 <footer><small>${t('mdHint')}</small><output id="noteCount"></output></footer></div>`,
  )
  const input = $('#noteInput'),
    preview = $('#notePreview'),
    tools = $('#mdTools'),
    warning = $('#noteWarning')
  let base = noteValue(), composing = false
  input.value = base
  const count = () => ($('#noteCount').textContent = input.value.length + ' / 8000')
  const showConflict = conflict => { warning.hidden = !conflict }
  const renderPreview = () => {
    const focus = rememberFocus(preview), scroll = preview.scrollTop
    preview.innerHTML = markdown(input.value).html || esc(t('mdNew'))
    preview.scrollTop = scroll
    if (focus) restoreFocus(preview, focus, $('#readMode'))
  }
  function acceptSaved(value) {
    const { selectionStart, selectionEnd, selectionDirection, scrollTop } = input
    if (input.value !== value) {
      input.value = value
      input.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
      input.scrollTop = scrollTop
      if (!preview.hidden) renderPreview()
    }
    base = value
    showConflict(false)
    count()
  }
  function storeDraft(overwrite = false) {
    if (!input.isConnected || !modal.open) return
    count()
    if (composing) return
    const saved = noteValue(), status = noteDraftStatus(base, input.value, saved)
    if (status === 'synchronized' || (status === 'remote' && !overwrite)) return acceptSaved(saved)
    if (status === 'conflict' && !overwrite) return showConflict(true)
    if (write('notes', input.value)) {
      acceptSaved(input.value)
      notesCard()
    }
  }
  editors.set(input, () => {
    if (composing) return
    const saved = noteValue(), status = noteDraftStatus(base, input.value, saved)
    if (status === 'conflict') showConflict(true)
    else if (status !== 'local') acceptSaved(saved)
  })
  count()
  input.addEventListener('compositionstart', () => { composing = true })
  input.addEventListener('compositionend', () => { composing = false; storeDraft() })
  input.oninput = event => { if (!event.isComposing) storeDraft(); else count() }
  warning.querySelector('button').onclick = () => storeDraft(true)
  function previewMode(on) {
    input.hidden = tools.hidden = on
    preview.hidden = !on
    syncConnected($('#writeMode').parentElement.children, on ? 'read' : 'write')
    if (on) renderPreview()
    else input.focus({ preventScroll: true })
  }
  $('#writeMode').onclick = () => previewMode(false)
  $('#readMode').onclick = () => previewMode(true)
  preview.onchange = (e) => {
    if (!e.target.matches('input[data-line]')) return
    input.value = changeTask(input.value, e.target)
    storeDraft()
  }
  function format(k) {
    const a = input.selectionStart,
      b = input.selectionEnd,
      s = input.value.slice(a, b)
    const prefix = { mdTitle: '# ', mdList: '- ', mdTask: '- [ ] ' }[k]
    const delim = { mdBold: '**', mdItalic: '*', mdCode: '`' }[k]
    const start = prefix ? input.value.slice(0, a).lastIndexOf('\n') + 1 : a
    const text = prefix
      ? input.value
          .slice(start, b)
          .split('\n')
          .map((l) => prefix + l)
          .join('\n')
      : delim
        ? delim + s + delim
        : '[' + (s || t('mdLink')) + '](https://)'
    if (input.value.length + text.length - b + start > 8000) return
    input.focus({ preventScroll: true })
    input.setRangeText(text, start, b, 'end')
    if (delim) input.setSelectionRange(a + delim.length, b + delim.length)
    if (k === 'mdLink') input.setSelectionRange(a + text.length - 9, a + text.length - 1)
    storeDraft()
  }
  tools.onclick = (e) => {
    const key = e.target.closest('button')?.dataset.mark
    if (key) format(key)
  }
  input.onkeydown = (e) => {
    if (e.isComposing) return
    const key = { KeyB: 'mdBold', KeyI: 'mdItalic', KeyK: 'mdLink' }[e.code]
    if (key && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      format(key)
    }
  }
  input.setSelectionRange(input.value.length, input.value.length)
}

// Public repositories only. No tokens or cookies, one cached snapshot per active feed.

export { notesCard, syncNote }
