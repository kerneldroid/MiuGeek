import { $ } from "../../mini-material3/dom.js"

let panel
let modal
const categories = {
  general: 'tune',
  theme: 'palette',
  pictures: 'image',
  widgets: 'schedule',
  search: 'search',
}
let section = 'general'
function setSection(next) { section = next }

function initPreferencesPanel() {
  panel = $('#settings')
  modal = $('#modal')
}

export { categories, initPreferencesPanel, modal, panel, section, setSection }
