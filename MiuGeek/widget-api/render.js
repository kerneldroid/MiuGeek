import { createBadge, createCard, createMetric, createProgress, createText, groupSurface } from '../mini-material3/index.js'
import { resolveWidgetValue, validateWidget } from './schema.js'
function createWidget(input, { data, document: doc = document } = {}) {
  const widget = validateWidget(input)
  const { node, body } = createCard(widget, doc)
  const grouped = widget.layout === 'grouped'
  if (grouped) groupSurface(body)
  for (const item of widget.items) {
    const value = resolveWidgetValue(item, data)
    let element
    if (item.type === 'metric') element = createMetric(item.label, value + (item.unit || ''), doc)
    else if (item.type === 'progress') element = createProgress(item.label, value, item.max ?? 100, doc)
    else if (item.type === 'badge') element = createBadge(String(value), doc)
    else element = createText(String(value), doc)
    if (grouped) {
      const row = doc.createElement('div')
      row.className = 'm3-card-group-row'
      row.append(element)
      element = row
    }
    body.append(element)
  }
  return node
}
export { createWidget }
