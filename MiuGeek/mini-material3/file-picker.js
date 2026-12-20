import { esc } from './dom.js'

// Visually replace the browser chrome without replacing the native, focusable input.
function filePicker({ id, label, empty, accept = '', icon = '' }) {
  return `<div class="m3-file-picker">
    <input type="file" class="m3-file-input" id="${esc(id)}" accept="${esc(accept)}" aria-describedby="${esc(id)}-filename">
    <label class="m3-file-button" for="${esc(id)}">${icon}<span>${esc(label)}</span></label>
    <span class="m3-file-name" id="${esc(id)}-filename" role="status" aria-live="polite" aria-atomic="true">${esc(empty)}</span>
  </div>`
}
function showFileName(input, name) {
  const output = input.closest('.m3-file-picker').querySelector('.m3-file-name')
  output.textContent = name
  output.title = name
}

export { filePicker, showFileName }
