import { esc } from './dom.js'

// An actual auto popover, with its native invoker, makes a second pointer click a dismissal.
function selectMenu({ id, triggerId, label, value, options, action, selectedIcon = '' }) {
  const selected = options.find(option => option.value === value) || options[0]
  return `<button type="button" class="m3-menu-trigger" id="${esc(triggerId)}" popovertarget="${esc(id)}" aria-label="${esc(label)} · ${esc(selected?.label || '')}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${esc(id)}">${esc(selected?.label || '')}<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 10h10l-5 5Z"/></svg></button><div class="m3-menu" popover="auto" id="${esc(id)}" role="listbox" aria-label="${esc(label)}">${options.map(option => `<button type="button" role="option" data-do="${esc(action)}" data-value="${esc(option.value)}" aria-selected="${value === option.value}">${esc(option.label)}${value === option.value ? selectedIcon : ''}</button>`).join('')}</div>`
}
// The native invoker must participate in popover light-dismiss. A delegated
// click that calls showPopover() would reopen the menu after pointer dismissal.
function bindSelectMenu(button, menu) {
  if (!button || !menu) return
  menu.onbeforetoggle = (event) => {
    if (event.newState !== 'open') return
    const pos = button.getBoundingClientRect()
    const below = innerHeight - pos.bottom
    menu.style.left = Math.max(8, pos.right - 208) + 'px'
    menu.style.top = (below >= 268 || below > pos.top ? pos.bottom + 4 : Math.max(6, pos.top - 264)) + 'px'
    menu.style.maxHeight = Math.max(100, Math.max(below, pos.top) - 10) + 'px'
  }
  menu.ontoggle = () => {
    const open = menu.matches(':popover-open')
    button.setAttribute('aria-expanded', String(open))
    if (open) menu.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true })
  }
  menu.onkeydown = (event) => {
    const options = [...menu.children],
      ix = options.indexOf(document.activeElement),
      count = options.length
    const next = { ArrowDown: (ix + 1) % count, ArrowUp: (ix + count - 1) % count, Home: 0, End: count - 1 }[event.key]
    if (next !== undefined) {
      event.preventDefault()
      options[next]?.focus()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      menu.hidePopover()
      button.focus()
    }
    if (event.key === 'Tab') menu.hidePopover()
  }
}

export { selectMenu, bindSelectMenu }
