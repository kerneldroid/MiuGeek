import { $ } from "../../mini-material3/dom.js"

let scrollFrame = 0
function scrollScene() {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    const distance = Math.max(1, Math.min(360, document.documentElement.scrollHeight - innerHeight))
    const amount = Math.min(1, Math.max(0, scrollY / Math.max(160, distance)))
    $('#art').style.setProperty('--zoom', 1 + amount * 0.045)
  })
}

function initSceneScroll() {
  addEventListener('scroll', scrollScene, { passive: true })
  addEventListener('resize', scrollScene)
  scrollScene()
}

export { initSceneScroll }
