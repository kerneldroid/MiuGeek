import { root } from "../core/preferences.js"
import { motionOK } from "../theme/shapes.js"

let transitioning = false
function transitionLayout(change) {
  if (!motionOK() || document.hidden) return change()
  if (transitioning) return
  if (document.startViewTransition) {
    transitioning = true
    root.classList.add('layoutMotion')
    const vt = document.startViewTransition(change)
    vt.finished.finally(() => {
      transitioning = false
      root.classList.remove('layoutMotion')
    })
  } else {
    const items = [...document.querySelectorAll('#editBar,#topTools,#hero,#finder,#shortcuts,#tray,article')]
    const rects = items.map((el) => el.getBoundingClientRect())
    change()
    items.forEach((el, i) => {
      const r = el.getBoundingClientRect(),
        p = rects[i]
      if (!r.height) return
      el.animate(
        [
          {
            transform: p.height
              ? 'translate(' + (p.x - r.x) + 'px,' + (p.y - r.y) + 'px)'
              : 'translateY(-14px)',
            opacity: p.height ? 1 : 0,
          },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 370, easing: 'cubic-bezier(.2,0,0,1)' },
      )
    })
  }
}

export { transitionLayout }
