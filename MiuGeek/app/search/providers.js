import { connectedList } from '../../mini-material3/index.js'
import { icon, save, state, t } from "../core/preferences.js"
import { logo } from "../links/shortcuts.js"
import { hideList, q } from "./omnibox.js"
import { modal, panel } from "../settings/preferences-panel.js"
import { sections } from "../settings/sections.js"
import { heading, show } from "../ui/dialogs.js"
import { $, esc, focusQuietly } from "../../mini-material3/dom.js"

let compact = false
function syncPlaceholder() {
  const text = t(compact ? 'shortPrompt' : 'prompt')
  if (q.placeholder !== text) q.placeholder = text
}

function enginePicker(settingsMode = false) {
  const duck = '<img alt="" src="' + esc($('#google img').getAttribute('src')) + '">'
  return connectedList({ label: t('engine'), heading: settingsMode, value: state.engine,
    options: [{ value: 'Google', label: 'Google', icon: logo('google') }, { value: 'DuckDuckGo', label: 'DuckDuckGo', icon: duck }],
    className: 'engineList', pref: 'engine', optionKey: 'provider', selectedIcon: icon('check') })
}

function syncEngineTrigger() {
  const engine = $('#google')
  if (!engine.querySelector('svg')) engine.insertAdjacentHTML('afterbegin', logo('google'))
  engine.querySelector('img').hidden = state.engine === 'Google'
  engine.querySelector('svg').toggleAttribute('hidden', state.engine !== 'Google')
  engine.title = t('engine') + ' · ' + state.engine
  engine.setAttribute('aria-label', engine.title)
  q.setAttribute('aria-label', t('prompt'))
  syncPlaceholder()
}

function initProviders() {
  const trigger = $('#google')
  // The layout already measures this box. Do not force a layout halfway
  // through home rendering, and keep the prompt responsive with the hero off.
  new ResizeObserver(([entry]) => {
    const next = Math.round(entry.borderBoxSize[0].inlineSize) < 650
    if (next === compact) return
    compact = next
    syncPlaceholder()
  }).observe($('main'), { box: 'border-box' })
  trigger.onclick = () => {
    hideList()
    // A touch-activated button is not always focused automatically.
    // Make it the return target instead of the previously active query field.
    focusQuietly(trigger)
    show(heading('engine') + enginePicker())
  }
  document.addEventListener('click', (e) => {
    const choice = e.target.closest('[data-provider]')
    if (!choice) return
    const quick = choice.closest('#modal')
    hideList()
    const changed = state.engine !== choice.dataset.provider
    if (changed) {
      save('engine', choice.dataset.provider)
      syncEngineTrigger()
    }
    if (quick) {
      modal.close()
      focusQuietly(trigger)
    } else {
      if (changed) sections(false, { animate: false, preserveScroll: true })
      focusQuietly(panel.querySelector('[data-provider="' + state.engine + '"]'))
    }
  })
}

export { enginePicker, initProviders, syncEngineTrigger }
