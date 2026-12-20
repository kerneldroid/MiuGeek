import { $ } from "../../mini-material3/dom.js"

function edges(el) {
  const y = el.classList.contains('folderGrid')
  const pos = y ? el.scrollTop : el.scrollLeft
  const rest = (y ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth) - pos
  el.style.setProperty('--start', Math.min(24, Math.max(0, pos)) + 'px')
  el.style.setProperty('--end', Math.min(24, Math.max(0, rest)) + 'px')
}
let strip
function fitStrip() {
  if (!strip.clientWidth) return
  const left = strip.scrollLeft
  strip.classList.remove('rail')
  if (new Set([...strip.children].map((b) => b.offsetTop)).size > 2) {
    strip.classList.add('rail')
    strip.scrollLeft = left
  }
  edges(strip)
}
let lastWidth
let resizeRails
// Keep the initial visible until a real icon decodes.

function initOverflow() {
  strip = $('#tray')
  resizeRails = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target === strip) {
        if (lastWidth !== strip.clientWidth) fitStrip()
        lastWidth = strip.clientWidth
      } else edges(target)
    }
  })
  resizeRails.observe(strip)
  new MutationObserver(fitStrip).observe(strip, { childList: true })
  document.fonts.addEventListener('loadingdone', fitStrip)
  document.addEventListener(
    'scroll',
    (e) => {
      if (e.target.matches?.('.folderGrid,.tabs,#tray')) edges(e.target)
    },
    true,
  )
  document.addEventListener(
    'wheel',
    (e) => {
      const el = e.target.closest('#tray.rail,.tabs')
      if (!el || e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY) return
      const x = el.scrollLeft
      el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      if (x !== el.scrollLeft) e.preventDefault()
    },
    { passive: false },
  )
}

export { edges, initOverflow, resizeRails }
