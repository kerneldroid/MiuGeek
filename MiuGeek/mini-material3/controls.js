import { esc } from "./dom.js"

// Labels, keys and values are treated as text. Icon and note slots accept trusted application markup.
function connectedGroup({ label, value, choices, selectedIcon = '' }) {
  return `<div class="segments" role="group" aria-label="${esc(label)}">${choices.map(option => {
    const attrs = Object.entries(option.data || {}).map(([name, val]) => {
      if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new TypeError('Invalid option data attribute')
      return ` data-${name}="${esc(val)}"`
    }).join('')
    const id = option.id ? ` id="${esc(option.id)}"` : ''
    const active = option.value === value
    return `<button type="button" aria-pressed="${active}" data-value="${esc(option.value)}"${id}${attrs}>${active ? selectedIcon : ''}${esc(option.label)}</button>`
  }).join('')}</div>`
}
function connectedButtons({ key, label, choices, value, selectedIcon = '', note = '' }) {
  const buttons = connectedGroup({ label, value, selectedIcon,
    choices: choices.map(option => ({ ...option, data: { do: 'set', key } })) })
  return `<div class="block"><div>${esc(label)}</div>${buttons}${note}</div>`
}
function syncConnected(buttons, value, selectedIcon = '') {
  for (const button of buttons) {
    const active = button.dataset.value === value
    button.setAttribute('aria-pressed', String(active))
    if (!active) button.querySelector('i')?.remove()
    else if (selectedIcon && !button.querySelector('i')) button.insertAdjacentHTML('afterbegin', selectedIcon)
  }
}
function switchRow({ key, label, hint = '', checked, indicator }) {
  return `<button type="button" class="row switch" data-do="toggle" data-key="${esc(key)}" role="switch" aria-checked="${!!checked}"><span>${esc(label)}${hint ? '<small>' + esc(hint) + '</small>' : ''}</span><span class="track"><span>${indicator}</span></span></button>`
}
function syncSwitch(button, checked, indicator) {
  if (!button) return
  button.setAttribute('aria-checked', String(!!checked))
  button.querySelector('.track > span').innerHTML = indicator
}
function slider({ id, outputId, label, value, min = 0, max = 100, suffix = '' }) {
  const level = Math.min(100, Math.max(0, 100 * (value - min) / (max - min || 1)))
  return `<div class="block"><label class="slider">${esc(label)} <span class="mdSlider" style="--level:${level}%"><input id="${esc(id)}" aria-label="${esc(label)}" type="range" min="${Number(min)}" max="${Number(max)}" value="${Number(value)}"><span class="mdTrack"><span class="mdThumb"></span></span></span><output id="${esc(outputId)}" for="${esc(id)}" data-suffix="${esc(suffix)}">${esc(value)}${esc(suffix)}</output></label></div>`
}
function syncSlider(input) {
  const level = 100 * (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min) || 1)
  input.closest('.mdSlider').style.setProperty('--level', Math.min(100, Math.max(0, level)) + '%')
  const output = input.closest('.slider').querySelector('output')
  output.value = input.value + output.dataset.suffix
}

export { connectedGroup, connectedButtons, slider, switchRow, syncConnected, syncSlider, syncSwitch }
