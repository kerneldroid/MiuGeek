import { state } from "../core/preferences.js"
import { motionOK, reduced } from "../theme/shapes.js"
import { timer } from "./clock.js"
import { $ } from "../../mini-material3/dom.js"
import { createWavyProgress } from "../../mini-material3/wavy-progress.js"

let progressLine

function initFocusProgress() {
  progressLine = createWavyProgress({
    element: () => $('.wave svg'), motionOK, reduced,
    reading: () => {
      const total = state.minutes * 60000, running = !!timer?.end
      return { total, running, remaining: running ? timer.end - Date.now() : (timer?.ms ?? (timer?.left ?? state.minutes * 60) * 1000) }
    },
  })
}

export { initFocusProgress, progressLine }
