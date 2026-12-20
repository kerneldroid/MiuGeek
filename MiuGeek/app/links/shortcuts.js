import { icon, state, t } from "../core/preferences.js"
import { folderTile, shortcutIcon } from "./folder-tile.js"
import { shapeSVG } from "../theme/shapes.js"
import { $, esc } from "../../mini-material3/dom.js"

const logos = {
  google:
    '<path fill="#4285f4" d="M23.5 12.3q0-1.2-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.7-2.4 3.5l3.9 3c2.3-2.1 3.5-5.1 3.5-8.8"/> <path fill="#34a853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8l-4 3A12 12 0 0 0 12 24"/><path fill="#fbbc04" d="M5.3 14.3a7 7 0 0 1 0-4.6l-4-3a12 12 0 0 0 0 10.6z"/><path fill="#ea4335" d="M5.3 9.7A7.1 7.1 0 0 1 17 6.9l3.5-3.4A12 12 0 0 0 1.3 6.7z"/>',
  Gmail:
    '<path fill="#4285f4" d="M0 6h4.8v15H1.5Q0 21 0 19z"/><path fill="#34a853" d="M24 6h-4.8v15h3.3q1.5 0 1.5-2z"/><path fill="#ea4335" d="M0 6q0-4 3.7-2.6L12 9.6l8.3-6.2Q24 2 24 6v2l-12 9L0 8z"/><path fill="#c5221f" d="M0 6q0-4 3.7-2.6l1.1.8v7.4L0 8z"/><path fill="#fbbc04" d="M24 6q0-4-3.7-2.6l-1.1.8v7.4L24 8z"/>',
  YouTube:
    '<rect fill="#ff0033" y="3.5" width="24" height="17" rx="5"/><path fill="white" d="M10 8v8l7-4z"/>',
  maps: '<path fill="#34a853" d="M12 24C10 24 10 20 6 15L18 2C27 12 14 17 13 23Z"/><path fill="#fbbc04" d="M6 15Q3 12 3 8L12 0Q16 0 18.5 2.6L6.7 16Z"/><path fill="#4285f4" d="M3 8Q3 4 6 2L12 7 4 13Z"/><path fill="#ea4335" d="M6 2Q10-1 16 .7L10 6Z"/><circle cx="12" cy="8.4" r="3.4" fill="white"/>',
  drive:
    '<path fill="#0f9d58" d="M0 16 8 2h8L4 23z"/><path fill="#4285f4" d="M4 23 8 16h16l-4 7z"/><path fill="#fbbc04" d="M8 2h8l8 14h-8z"/><path fill="#ea4335" d="m16 16 4 7 4-7z"/><path fill="#1967d2" d="M0 16h8l-4 7z"/><path fill="#188038" d="M8 2h8l-4 7z"/>',
  GitHub:
    '<path fill="#24242a" d="M12 0a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.3c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.7-1.4-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1 1.9 2.9 1.4 3.5 1.1.1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6A4.7 4.7 0 0 1 5.7 8c-.1-.3-.6-1.6.1-3.3 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 3 .1 3.3a4.7 4.7 0 0 1 1.2 3.3c0 4.7-2.8 5.7-5.5 6 .5.4.8 1.2.8 2.3v3.2c0 .3.2.7.8.6A12 12 0 0 0 12 0"/>',
  translate:
    '<rect x="8" y="5" width="15" height="18" rx="2" fill="#eee" stroke="#93969b"/><path stroke="#60646a" stroke-width="1.5" fill="none" d="M12 10h9m-4-2v2m2 0q-1 5-6 8m1-6 7 6"/><path fill="#4285f4" d="M1 1h11l5 18H1z"/><path stroke="white" stroke-width="1.7" fill="none" d="M9.8 7a4 4 0 1 0 1.1 3H7"/>',
  Reddit:
    '<circle cx="12" cy="12" r="12" fill="#ff4500"/><path stroke="white" fill="none" d="m12 9 1-5 4 1"/><g fill="white"><circle cx="17" cy="5" r="1.5"/><circle cx="5" cy="11" r="2"/><circle cx="19" cy="11" r="2"/><ellipse cx="12" cy="13" rx="7.8" ry="5.5"/></g><g fill="#ff4500"><circle cx="9" cy="12.5" r="1.4"/><circle cx="15" cy="12.5" r="1.4"/><path d="M9 15q3 2 6 0-3 4-6 0"/></g>',
}
const logo = (k) => `<svg aria-hidden="true" viewBox="0 0 24 24">${logos[k]}</svg>`
const linkName = (item) => item.name || t(item.key)
const target = () => (state.newTab ? ' target="_blank" rel="noopener noreferrer"' : '')
function links() {
  $('#shortcuts').hidden = !state.shortcuts
  $('#shortcuts').innerHTML =
    state.links
      .map((x, i) =>
        x.items
          ? folderTile(x, i)
          : `<a href="${esc(x.url)}" data-index="${i}" title="${esc(linkName(x))}"${target()}>${shortcutIcon(x)}<b>${esc(linkName(x))}</b></a>`,
      )
      .join('') + `<button data-do="add"><span>${shapeSVG(0)}${icon('add')}</span><b>${t('add')}</b></button>`
}

export { linkName, links, logo, logos, target }
