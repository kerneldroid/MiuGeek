import { createWidget } from '../../widget-api/index.js'
import { state, t } from '../core/preferences.js'
import { readWidgetData } from './network.js'
import { approvalFor, widgets } from './store.js'

const perWidget = new Map()
const refreshInterval = 60000
const manualDelay = 5000
function statusLine(article) { return article.querySelector('.custom-widget-status') }
function drawContents(article, widget, info) {
  // Keep the real title and editing controls in one stable header. A data
  // refresh only replaces the recipe body, never the focused card controls.
  const view = createWidget(widget, { data: info.data })
  let card = article.querySelector('.m3-card')
  if (card) {
    card.dataset.tone = view.dataset.tone
    card.querySelector('.m3-card-title').textContent = widget.title
    card.querySelector('.m3-card-body').replaceWith(view.querySelector('.m3-card-body'))
  } else {
    card = view
    const title = card.querySelector('.m3-card-title')
    const header = document.createElement('div')
    header.className = 'custom-widget-head'
    title.replaceWith(header)
    header.append(title)
    article.prepend(card)
  }

  let footer = statusLine(article)
  if (!widget.source) { footer?.remove(); return }
  if (!footer) {
    footer = document.createElement('div')
    footer.className = 'custom-widget-status'
    const message = document.createElement('small')
    message.setAttribute('role', 'status')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'pill'
    button.onclick = () => refreshWidget(article, widget, info, true)
    footer.append(message, button)
    card.after(footer)
  }
  footer.inert = document.documentElement.dataset.edit === 'true'
  footer.firstElementChild.textContent = t(info.status)
  const button = footer.lastElementChild
  button.hidden = !info.endpoint
  button.disabled = info.status === 'widgetLoading'
  button.textContent = t('widgetRefresh')
}
function clearRetry(info) {
  if (!info?.retryTimer) return
  clearTimeout(info.retryTimer)
  info.retryTimer = null
}
function stopActivity(info) {
  clearRetry(info)
  if (!info?.activity) return
  const activity = info.activity
  info.activity = null
  info.status = activity.previousStatus
  info.retryAt = info.last + manualDelay
  activity.controller.abort()
}
function invalidateWidget(id) {
  stopActivity(perWidget.get(id))
  perWidget.delete(id)
}
function canRequest(article, widget) {
  return state[widget.id] === true && !article.hidden && !document.hidden && document.documentElement.dataset.edit !== 'true'
}
function refreshWidget(article, widget, info, fromButton = false) {
  if (!info.endpoint || approvalFor(widget) !== info.endpoint || info.activity || !canRequest(article, widget)) return
  // Allow retry of a failed request, but not a burst or rebuild-triggered polling loop.
  const delay = (info.retryAt || info.last + (fromButton ? manualDelay : refreshInterval)) - Date.now()
  if (delay > 0) {
    // Only interrupted work resumes on a timer, never ordinary polling.
    if (info.retryAt && !info.retryTimer) info.retryTimer = setTimeout(() => {
      info.retryTimer = null
      if (perWidget.get(widget.id) === info && article.isConnected) refreshWidget(article, widget, info)
    }, delay)
    return
  }
  if (navigator.onLine === false) {
    info.status = info.data ? 'widgetStale' : 'widgetNetworkError'
    drawContents(article, widget, info)
    return
  }
  clearRetry(info)
  info.retryAt = 0
  const activity = { controller: new AbortController(), previousStatus: info.status }
  info.activity = activity
  info.last = Date.now()
  info.status = 'widgetLoading'
  drawContents(article, widget, info)
  const current = () => perWidget.get(widget.id) === info && info.activity === activity && article.isConnected
  const live = () => current() && canRequest(article, widget) && approvalFor(widget) === info.endpoint
  readWidgetData(widget.source, { approvedEndpoint: info.endpoint, signal: activity.controller.signal }).then(data => {
    if (!live()) return
    info.data = data
    info.status = 'widgetLive'
  }, error => {
    if (!live()) return
    info.status = info.data ? 'widgetStale' : error.code === 'widgetBadResponse' ? 'widgetBadResponse' : 'widgetNetworkError'
  }).finally(() => {
    if (!current()) return
    if (!live()) {
      stopActivity(info)
      // Reconcile a grant changed in another tab before its storage event is delivered.
      mountCustomWidgets()
      return
    }
    info.activity = null
    drawContents(article, widget, info)
  })
}
function mountCustomWidgets() {
  const board = document.querySelector('#widgets')
  const custom = widgets()
  const kept = new Set(custom.map(item => item.id))
  for (const el of board.querySelectorAll('.custom-widget')) {
    if (!kept.has(el.id)) { invalidateWidget(el.id); el.remove() }
  }
  for (const widget of custom) {
    let article = document.getElementById(widget.id)
    if (!article) {
      article = document.createElement('article')
      article.className = 'custom-widget'
      article.id = widget.id
      board.append(article)
    }
    article.hidden = !state[widget.id]
    const signature = JSON.stringify(widget)
    const endpoint = approvalFor(widget)
    let info = perWidget.get(widget.id)
    if (!info || info.signature !== signature || info.endpoint !== endpoint) {
      invalidateWidget(widget.id)
      info = { signature, endpoint, last: 0, status: widget.source ? endpoint ? 'widgetReady' : 'widgetNoApproval' : '' }
      perWidget.set(widget.id, info)
      statusLine(article)?.remove()
    }
    if (!canRequest(article, widget)) stopActivity(info)
    drawContents(article, widget, info)
    if (canRequest(article, widget)) queueMicrotask(() => {
      // A cross-tab layout update may replace the transient tree in this turn.
      if (perWidget.get(widget.id) === info && article.isConnected) refreshWidget(article, widget, info)
    })
  }
}
function initWidgetCards() {
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === 'mg.widgetApprovals') mountCustomWidgets()
  })
  document.addEventListener('visibilitychange', mountCustomWidgets)
  window.addEventListener('online', mountCustomWidgets)
}
export { initWidgetCards, invalidateWidget, mountCustomWidgets }
