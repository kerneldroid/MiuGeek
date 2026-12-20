import { spring } from "./motion.js"

function createSnackbar({ bar, describe, host, closeIcon }) {
  const text = bar.querySelector('[role=status]'),
    close = bar.querySelector('.snackClose'),
    action = bar.querySelector('.snackAction')
  close.innerHTML = closeIcon
  const pending = []
  let current = '',
    leaving = false,
    timeout,
    remaining = 0,
    started = 0,
    hover = false
  const topLayer = typeof bar.showPopover === 'function'
  if (!topLayer) bar.removeAttribute('popover')
  bar.style.setProperty('--snackEffect', spring(1, 3800, 0.15))
  function place() {
    if (!current) return
    // Keep the live region and buttons in the active modal's accessible subtree.
    const activeHost = host()
    if (bar.parentNode !== activeHost) {
      if (topLayer && bar.matches(':popover-open')) bar.hidePopover()
      activeHost.append(bar)
      hover = false
    }
    bar.hidden = false
    if (topLayer && !bar.matches(':popover-open')) bar.showPopover()
    const vv = window.visualViewport
    bar.style.setProperty('--keyboard', Math.max(0, vv ? innerHeight - vv.height - vv.offsetTop : 0) + 'px')
  }
  function render() {
    const item = describe(current)
    text.textContent = item.text
    action.hidden = !item.action
    action.textContent = item.action?.label || ''
    close.setAttribute('aria-label', item.closeLabel)
    close.title = item.closeLabel
    measure()
  }
  function measure() {
    if (!current) return
    bar.classList.toggle('multiline', text.offsetHeight > 21)
  }
  function schedule() {
    if (!current || leaving) return
    if (timeout !== undefined) {
      clearTimeout(timeout)
      remaining -= performance.now() - started
      timeout = undefined
    }
    if (document.hidden || hover || bar.contains(document.activeElement)) return
    started = performance.now()
    timeout = setTimeout(dismiss, Math.max(0, remaining))
  }
  function next() {
    if (current || !pending.length || document.hidden) return
    current = pending.shift()
    place()
    render()
    remaining = !action.hidden || bar.classList.contains('multiline') ? 10000 : 4000
    bar.classList.add('shown')
    schedule()
  }
  function dismiss() {
    if (!current || leaving) return
    leaving = true
    clearTimeout(timeout)
    timeout = undefined
    bar.classList.remove('shown')
    // A reduced-motion preference or an interrupted transition can finish immediately.
    const finish = () => {
      if (topLayer && bar.matches(':popover-open')) bar.hidePopover()
      bar.hidden = true
      text.textContent = ''
      bar.classList.remove('multiline')
      document.body.append(bar)
      current = ''
      leaving = hover = false
      next()
    }
    const animations = bar.getAnimations().filter((a) => a.transitionProperty === 'opacity')
    if (animations.length) Promise.allSettled(animations.map((a) => a.finished)).then(finish)
    else finish()
  }
  close.onclick = dismiss
  action.onclick = () => {
    if (leaving || !current) return
    const run = describe(current).action?.run
    if (!run) return
    dismiss()
    run()
  }
  bar.onpointerenter = (e) => {
    if (e.pointerType === 'mouse') {
      hover = true
      schedule()
    }
  }
  bar.onpointerleave = () => {
    hover = false
    schedule()
  }
  bar.onfocusin = schedule
  bar.onfocusout = () => queueMicrotask(schedule)
  document.addEventListener('visibilitychange', () => {
    schedule()
    next()
  })
  const observer = new MutationObserver(() => {
    if (current) {
      place()
      schedule()
    }
  })
  for (const dialog of document.querySelectorAll('dialog'))
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'], childList: true })
  new MutationObserver(() => {
    if (current && document.documentElement.lang) render()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  new ResizeObserver(measure).observe(text)
  window.visualViewport?.addEventListener('resize', place)
  window.visualViewport?.addEventListener('scroll', place)
  return (key) => {
    if ((key === current && !leaving) || pending.includes(key)) return
    pending.push(key)
    next()
  }
}

export { createSnackbar }
