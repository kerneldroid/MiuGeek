const $ = (selector, scope = document) => scope.querySelector(selector)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
function iconButton(action, markup, title, cls = '') {
  return `<button type="button" data-do="${esc(action)}" class="${esc(cls)}" aria-label="${esc(title)}" title="${esc(title)}">${markup}</button>`
}
function focusQuietly(element) {
  element?.focus({ preventScroll: true })
}
const focusable = 'button,input,textarea,select,a[href],[tabindex],[contenteditable="true"]'
const focusKey = (node) => JSON.stringify([node.localName, ...[
  'id', 'name', 'type', 'href', 'data-do', 'data-key', 'data-value',
  'data-provider', 'data-index', 'data-config', 'data-feed', 'data-dialog-title',
].map(attr => node.getAttribute(attr))])
const focusMatches = (scope, key) => [...scope.querySelectorAll(focusable)].filter(node => focusKey(node) === key)
function rememberFocus(scope) {
  const active = scope.ownerDocument.activeElement
  if (!active || !scope.contains(active) || !active.matches(focusable)) return null
  const key = focusKey(active)
  return { key, position: focusMatches(scope, key).indexOf(active) }
}
function restoreFocus(scope, snapshot, fallback) {
  const matched = snapshot && focusMatches(scope, snapshot.key)[snapshot.position]
  focusQuietly(matched && !matched.matches(':disabled') && !matched.closest('[hidden],[inert]') ? matched : fallback)
}
function prepareDialogFocus(element) {
  const heading = element.querySelector('h2')
  if (heading) {
    // Set before showModal so the browser never visits a field to choose initial focus.
    heading.setAttribute('tabindex', '-1')
    heading.setAttribute('autofocus', '')
    element.setAttribute('aria-label', heading.textContent)
    element.removeAttribute('autofocus')
  } else {
    element.setAttribute('autofocus', '')
  }
  return heading
}
function showDialog(element) {
  const heading = prepareDialogFocus(element)
  if (!element.open) {
    element.showModal()
    if (heading !== element.ownerDocument.activeElement) focusQuietly(heading)
  }
}
function openDialog(element, html) {
  const previous = element.open && element.querySelector('[data-dialog-title]')?.dataset.dialogTitle
  const saved = element.open ? rememberFocus(element) : null
  const scroll = element.scrollTop
  element.innerHTML = html
  if (!element.open) {
    showDialog(element)
    return
  }
  const heading = prepareDialogFocus(element)
  if (previous && previous === heading?.dataset.dialogTitle) {
    if (saved) restoreFocus(element, saved, heading)
    element.scrollTop = scroll
  } else {
    element.scrollTop = 0
    focusQuietly(heading)
  }
}
function rowMarkup(label, content, hint = '') {
  return `<div class="row"><span>${esc(label)}${hint ? '<small>' + esc(hint) + '</small>' : ''}</span>${content}</div>`
}

export { $, esc, focusQuietly, iconButton, openDialog, rememberFocus, restoreFocus, rowMarkup, showDialog }
