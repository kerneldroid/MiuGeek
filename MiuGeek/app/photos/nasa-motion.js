import { nasaVideo } from './nasa-catalog.js'
import { Nature } from './provider.js'

const reducedData = () => matchMedia('(prefers-reduced-data: reduce)')
const mayPlayNASA = ({enabled, motion, visible, saveData}) => enabled && motion && visible && !saveData
function awaitFrame(video, signal) {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const fail = () => finish(Error('video decode'))
    const ready = () => finish()
    const timer = setTimeout(fail, 4000)
    function finish(error) {
      clearTimeout(timer)
      video.removeEventListener('loadeddata', ready)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
      if (error) reject(error)
      else resolve()
    }
    video.addEventListener('loadeddata', ready, {once: true})
    video.addEventListener('error', fail, {once: true})
    signal.addEventListener('abort', fail, {once: true})
  })
}
function nasaMotion(paletteChange) {
  let job, watchedData
  const seed = () => job?.visible ? job.seed : undefined
  function reveal(active, show) {
    if (active !== job || active.visible === show) return
    active.visible = show
    active.video.classList.toggle('playing', show)
    paletteChange()
  }
  function destroy() {
    if (!job) return
    const active = job
    reveal(active, false)
    job = null
    active.control.abort()
    active.video.pause()
    active.video.removeAttribute('src')
    active.video.load()
    active.video.remove()
    if (active.blobUrl) URL.revokeObjectURL(active.blobUrl)
  }
  function watch(update) {
    watchedData = reducedData()
    watchedData.addEventListener('change', update)
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', update)
    navigator.connection?.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
  }
  function update(item, layer, enabled, motion) {
    const url = enabled && item && layer ? nasaVideo(item.id, item.quality) : undefined
    const saveData = Boolean(navigator.connection?.saveData || watchedData?.matches)
    if (!url || !motion || saveData || job?.layer !== layer || job?.url !== url) destroy()
    if (!url || !motion || saveData) return
    if (!mayPlayNASA({enabled, motion, visible: !document.hidden, saveData})) {
      if (job?.ready) {
        job.allowed = false
        job.video.pause()
        reveal(job, false)
      } else destroy() // Don't complete a pending download/decode in a hidden tab.
      return
    }
    if (!job) {
      const video = document.createElement('video')
      video.className = 'scene-video'
      video.setAttribute('aria-hidden', 'true')
      video.muted = video.defaultMuted = true
      video.playsInline = video.loop = video.disablePictureInPicture = true
      video.preload = 'auto'
      const active = job = {layer, url, video, control: new AbortController(), allowed: true, visible: false}
      layer.append(video)
      prepare(active)
    } else {
      job.allowed = true
      if (job.ready && job.video.paused) play(job)
    }
  }
  async function prepare(active) {
    const {video, control: {signal}} = active
    try {
      const blob = await Nature.nasaClip(active.url, signal)
      if (job !== active || signal.aborted || document.hidden) return
      const frame = awaitFrame(video, signal)
      video.src = active.blobUrl = URL.createObjectURL(blob)
      await frame
      if (job !== active || signal.aborted) return
      if (video.videoWidth < 320 || video.videoWidth > 1280 || video.videoHeight < 160 ||
          video.videoHeight > 720 || !Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 180)
        throw Error('Unexpected NASA video geometry')
      try { active.seed = Nature.extract(video) } catch {} // Poster seed is a valid fallback.
      active.ready = true
      video.addEventListener('error', () => {
        if (job === active && active.ready) {
          active.ready = false
          reveal(active, false)
        }
      })
      await play(active)
    } catch {
      if (job === active) {
        reveal(active, false)
        if (active.blobUrl) URL.revokeObjectURL(active.blobUrl)
        active.blobUrl = null
        video.removeAttribute('src')
        video.load()
      }
    }
  }
  async function play(active) {
    if (active.playing || !active.allowed || document.hidden) return
    active.playing = true
    try {
      await active.video.play()
      if (job !== active || !active.allowed || document.hidden) active.video.pause()
      else reveal(active, true)
    } catch {
      reveal(active, false)
    } finally {
      active.playing = false
    }
  }
  return {seed, watch, update, destroy}
}

export { mayPlayNASA, nasaMotion }
