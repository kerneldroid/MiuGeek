import { icon, state, t } from "../core/preferences.js"
import { connectedButtons, switchRow } from "../../mini-material3/controls.js"
import { rowMarkup } from "../../mini-material3/dom.js"

const row = (key, content, hint = '') => rowMarkup(t(key), content, hint ? t(hint) : '')
function toggle(key, hint = '') {
  return switchRow({ key, label: t(key), hint: hint ? t(hint) : '', checked: state[key], indicator: icon(state[key] ? 'check' : 'close') })
}
function group(key, choices, note = '') {
  return connectedButtons({ key, label: t(key), value: state[key], note, selectedIcon: icon('check'),
    choices: choices.map(value => ({ value, label: key === 'unit' ? '°' + value : t(value) })) })
}

export { group, row, toggle }
