import { ext, icon, state } from "../core/preferences.js"
import { linkName } from "./shortcuts.js"
import { $, esc } from "../../mini-material3/dom.js"

const iconsByHost = new Map()
function siteMark(x) {
  const letter = esc(Array.from(linkName(x))[0]?.toUpperCase() || '') || icon('public')
  if (!state.siteIcons) return letter
  try {
    const host = new URL(x.url).hostname
    if (
      !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ||
      /\.(local|internal|lan|home|onion|test|invalid|localhost|example|arpa)$/.test(host)
    )
      return letter
    return '<em class="siteIcon" data-host="' + host + '">' + letter + '</em>'
  } catch {
    return letter
  }
}
async function iconSource(host) {
  if (!ext) return 'https://' + host + '/favicon.ico?mg=1'
  const res = await fetch('https://icons.duckduckgo.com/ip3/' + host + '.ico', {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok || !res.body) return
  const reader = res.body.getReader(),
    parts = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 131072) {
      await reader.cancel()
      return
    }
    parts.push(value)
  }
  const buf = new Uint8Array(await new Blob(parts).arrayBuffer())
  const png = buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71
  if (!png && !(buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0)) return
  return URL.createObjectURL(new Blob([buf], { type: png ? 'image/png' : 'image/x-icon' }))
}
function hydrateIcons(area) {
  for (const el of area.querySelectorAll('.siteIcon[data-host]')) {
    const host = el.dataset.host
    delete el.dataset.host
    if (!iconsByHost.has(host))
      iconsByHost.set(
        host,
        iconSource(host).catch(() => null),
      )
    iconsByHost.get(host).then((src) => {
      if (!el.isConnected || !src) return
      const img = new Image()
      img.alt = ''
      if (el.closest('#shortcuts [data-kind="link"] .handle')) img.draggable = false
      img.referrerPolicy = 'no-referrer'
      img.onload = () => {
        if (el.isConnected) el.replaceChildren(img)
      }
      img.src = src
    })
  }
}

function initSiteIcons() {
  for (const area of [$('#shortcuts'), $('#modal')]) {
    new MutationObserver(() => hydrateIcons(area)).observe(area, { childList: true, subtree: true })
  }
}

export { initSiteIcons, siteMark }
