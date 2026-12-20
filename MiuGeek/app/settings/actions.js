import { icon, loadPreferences, read, replacePreferences, save, state, t, write } from "../core/preferences.js"
import { setupRepo } from "../github/feed.js"
import { home } from "../home.js"
import { beginEdit, editing, finishEdit, hideItem, restoreItem } from "../layout/editor.js"
import { transitionLayout } from "../layout/transition.js"
import { editLink } from "../links/edit-link.js"
import { manageFolder, openFolder } from "../links/folders.js"
import { syncNote } from "../notes/editor.js"
import { changePhoto, configurePhoto, grade, pinPhoto, resetSceneQueue, showCredit } from "../photos/scene.js"
import { hideList } from "../search/omnibox.js"
import { group } from "./controls.js"
import { modal, panel, section, setSection } from "./preferences-panel.js"
import { revealSettingsTab, sections, settings, update } from "./sections.js"
import { generatePalette, setColor, undoColor } from "../theme/palette.js"
import { heading, show } from "../ui/dialogs.js"
import { toast } from "../ui/notifications.js"
import { forecast, loadWeather, locate, locationDialog, places, restoreForecast, selectCity, weatherKey } from "../weather/forecast.js"
import { reloadTimer, renderCalendar, tick, timerAction } from "../widgets/clock.js"
import { syncSlider } from "../../mini-material3/controls.js"
import { $, focusQuietly, rememberFocus, restoreFocus } from "../../mini-material3/dom.js"



function initActions() {
  $('#shortcuts').oncontextmenu = (e) => {
    if (editing) return
    const a = e.target.closest('a')
    if (!a || e.shiftKey) return
    e.preventDefault()
    editLink(+a.dataset.index)
  }
  panel.onchange = (e) => {
    if (e.target.id === 'seed') setColor(e.target.value)
    if (e.target.id === 'intensity') save('tint', +e.target.value)
  }
  document.addEventListener('click', (e) => {
    if (e.target.matches('dialog')) {
      const r = e.target.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        e.target.close()
      return
    }
    const el = e.target.closest('[data-do]')
    if (!el) return
    const { do: a, key: k, value: v } = el.dataset
    const i = +el.dataset.i
    const keyboardFocus = e.detail === 0 && document.activeElement === el ? rememberFocus(panel) : null
    switch (a) {
      case 'languageChoice':
        $('#languages')?.hidePopover()
        if (state.language !== v) update('language', v)
        focusQuietly($('#lang'))
        return
      case 'purge':
        configurePhoto('purge')
        break
      case 'folder':
        openFolder(+el.dataset.index)
        break
      case 'manageFolder':
        manageFolder(+el.dataset.index)
        break
      case 'makeFolder':
        manageFolder()
        break
      case 'toggle':
        update(k, !state[k], el)
        break
      case 'set':
        if (el.getAttribute('aria-pressed') !== 'true') update(k, k === 'minutes' ? +v : v, el)
        break
      case 'section':
        setSection(k)
        $('#filter').value = ''
        sections()
        $('#sections').scrollTop = 0
        revealSettingsTab()
        break
      case 'repoSetup':
        setupRepo()
        break
      case 'settings':
        focusQuietly(el)
        settings()
        break
      case 'close':
        el.closest('dialog').close()
        break
      case 'random':
        generatePalette()
        break
      case 'color':
        setColor(v)
        break
      case 'clearHistory':
        write('history', [])
        el.innerHTML = t('clearHistory') + icon('check')
        break
      case 'add':
        editLink()
        break
      case 'duration':
        show(heading('minutes') + group('minutes', [5, 15, 25, 45, 60]))
        break
      case 'editMode':
        transitionLayout(() => beginEdit())
        break
      case 'finish':
        transitionLayout(() => finishEdit(true))
        break
      case 'cancel':
        transitionLayout(() => finishEdit(false))
        break
      case 'photo':
        changePhoto()
        break
      case 'pin':
        pinPhoto()
        break
      case 'credit':
        showCredit()
        break
      case 'undoColor':
        undoColor()
        break
      case 'restore':
        transitionLayout(() => restoreItem(k))
        break
      case 'hideItem':
        transitionLayout(() => hideItem(k))
        break
      case 'editTile':
        editLink(+el.dataset.index)
        break
      case 'play':
      case 'reset':
        timerAction(a)
        break
      case 'month':
        renderCalendar(new Date(), true)
        break
      case 'prev':
      case 'next': {
        const d = new Date(+$('.month').dataset.date)
        d.setDate(1)
        d.setMonth(d.getMonth() + (a === 'prev' ? -1 : 1))
        renderCalendar(d, true)
        focusQuietly(modal.querySelector('[data-do="' + a + '"]'))
        break
      }
      case 'forecast':
        forecast()
        break
      case 'location':
        locationDialog()
        break
      case 'refresh':
        el.firstChild.classList.add('spin')
        loadWeather(true)
        break
      case 'locate':
        locate()
        break
      case 'place': {
        const x = places[i]
        if (x) selectCity({ lat: x.latitude, lon: x.longitude, name: x.name })
        break
      }
    }
    if (k === 'minutes' && a === 'set' && modal.open) modal.close()
    if (keyboardFocus && !el.isConnected && panel.open && !modal.open && document.activeElement === document.body)
      restoreFocus(panel, keyboardFocus, $('.head h2', panel))
  })
  window.addEventListener('storage', (e) => {
    if (e.key === 'mg.state') {
      if (modal.open && (editing || modal.querySelector('#editor,#folderForm,.folderGrid'))) modal.close()
      if (editing) {
        finishEdit(false)
        toast('changed')
      }
      hideList()
      const oldEpoch = state.epoch
      replacePreferences(loadPreferences())
      if (state.epoch !== oldEpoch) {
        resetSceneQueue()
      }
      home()
      loadWeather()
      if (panel.open) settings(section)
    }
    if (e.key === 'mg.timer') {
      reloadTimer()
      tick()
    }
    if (e.key === 'mg.notes') syncNote()
    if (e.key === 'mg.forecast') {
      const saved = read('forecast', null)
      if (saved?.key === weatherKey()) {
        restoreForecast(saved)
      }
    }
  })
  if (location.hash === '#settings') settings()
  panel.addEventListener('input', (e) => {
    if (e.target.id === 'intensity') {
      state.tint = +e.target.value
      syncSlider(e.target)
      grade()
    }
  })
}

export { initActions }
