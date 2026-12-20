import { logo, logos } from "./shortcuts.js"
import { siteMark } from "./site-icons.js"
import { shapeSVG } from "../theme/shapes.js"
import { esc } from "../../mini-material3/dom.js"

function linkMark(item) {
  const key = Object.hasOwn(logos, item.key) ? item.key : ''
  return `<em class="shortcut-mark" aria-hidden="true"${key === 'GitHub' ? ' data-brand="github"' : ''}>${key ? logo(key) : siteMark(item)}</em>`
}
function shortcutIcon(item) {
  return `<span class="shortcut-icon" aria-hidden="true">${shapeSVG(0)}${linkMark(item)}</span>`
}
function folderTile(x, i) {
  return `<button data-do="folder" data-index="${i}" title="${esc(x.name)}"><span>${shapeSVG(0)}<strong class="miniGrid">${x.items
    .slice(0, 4)
    .map(linkMark)
    .join('')}</strong></span><b>${esc(x.name)}</b></button>`
}

export { folderTile, shortcutIcon }
