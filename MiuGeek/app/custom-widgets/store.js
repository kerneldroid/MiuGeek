import { read, state, write } from '../core/preferences.js'
import { endpointFor, maxWidgets, parseWidget, validateWidget } from '../../widget-api/index.js'
const sameId = id => widget => widget.id === id
const widgets = () => state?.customWidgets || []
function cleanWidgets(raw) {
  const result = [], ids = new Set()
  if (!Array.isArray(raw)) return result
  for (const entry of raw.slice(0, maxWidgets * 2)) {
    try {
      const item = validateWidget(entry)
      if (ids.has(item.id)) continue
      ids.add(item.id)
      result.push(item)
      if (result.length >= maxWidgets) break
    } catch { /* Ignore invalid records from an older or damaged save file. */ }
  }
  return result
}
function findWidget(id) { return widgets().find(sameId(id)) }
function widgetTitle(id) { return findWidget(id)?.title }
function approvalRecord(widget) {
  if (!widget.source) return null
  return { endpoint: endpointFor(widget.source), recipe: JSON.stringify(widget) }
}
function approvalFor(widget, approvals = read('widgetApprovals', {})) {
  const record = approvals?.[widget.id]
  if (!record || typeof record !== 'object') return null
  const expected = approvalRecord(widget)
  return expected && record.endpoint === expected.endpoint && record.recipe === expected.recipe ? expected.endpoint : null
}
function setApproval(widget, allow) {
  const saved = read('widgetApprovals', {})
  // Update only this widget. Another open tab may have a newer widget list.
  const approvals = saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {}
  delete approvals[widget.id]
  if (allow && widget.source) approvals[widget.id] = approvalRecord(widget)
  write('widgetApprovals', approvals)
}
const saveWidgets = () => write('state', state)
function installWidget(raw, replaceId = null, persist = saveWidgets) {
  const item = parseWidget(raw)
  const existing = findWidget(item.id)
  if (existing && (existing.id !== replaceId || findWidget(replaceId) !== existing)) throw new Error('widgetDuplicate')
  if (replaceId && replaceId !== item.id) throw new Error('widgetIdChanged')
  if (!existing && widgets().length >= maxWidgets) throw new Error('widgetLimit')
  if (existing) setApproval(existing, false)
  state.customWidgets = existing ? widgets().map(w => w.id === item.id ? item : w) : [...widgets(), item]
  if (!existing) { state.order.push(item.id); state[item.id] = true }
  persist(item.id)
  return item
}
function removeWidget(id, persist = saveWidgets) {
  const item = findWidget(id)
  if (!item) return
  setApproval(item, false)
  state.customWidgets = widgets().filter(w => w.id !== id)
  state.order = state.order.filter(w => w !== id)
  delete state[id]
  persist(id)
}
export { approvalFor, approvalRecord, cleanWidgets, findWidget, installWidget, removeWidget, setApproval, widgetTitle, widgets }
