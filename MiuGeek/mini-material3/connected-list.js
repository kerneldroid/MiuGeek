import { esc } from './dom.js'
// Vertical single-choice connected buttons; caller-supplied icons are trusted markup.
function connectedList({ label, heading = true, options, value, className = '', pref = '', optionKey = 'value', selectedIcon = '' }) {
  if (!/^[a-z][a-z0-9-]*$/.test(optionKey)) throw new TypeError('Invalid option data attribute')
  return `<div class="m3-connected-list block ${esc(className)}" role="group" aria-label="${esc(label)}" data-pref="${esc(pref)}">${heading ? '<div>' + esc(label) + '</div>' : ''}${options.map(option => `<button type="button" data-${optionKey}="${esc(option.value)}" aria-pressed="${option.value === value}">${option.icon || ''}${esc(option.label)}${option.value === value ? selectedIcon : ''}</button>`).join('')}</div>`
}
export { connectedList }
