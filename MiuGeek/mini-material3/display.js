function element(doc, tag, className, text) {
  const node = doc.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
function createCard({ title, tone = 'surface' }, doc = document) {
  const node = element(doc, 'section', 'm3-card')
  node.dataset.tone = ['surface', 'primary', 'secondary', 'tertiary'].includes(tone) ? tone : 'surface'
  node.append(element(doc, 'h2', 'm3-card-title', title))
  const body = element(doc, 'div', 'm3-card-body')
  node.append(body)
  return { node, body }
}
function createText(value, doc = document) { return element(doc, 'p', 'm3-card-text', value) }
function createBadge(value, doc = document) { return element(doc, 'span', 'm3-chip', value) }
function createMetric(label, value, doc = document) {
  const node = element(doc, 'div', 'm3-metric')
  node.append(element(doc, 'span', 'm3-metric-label', label), element(doc, 'strong', 'm3-metric-value', value))
  return node
}
function createProgress(label, value, max = 100, doc = document) {
  const node = element(doc, 'div', 'm3-progress')
  const caption = element(doc, 'div', 'm3-progress-label')
  const progress = doc.createElement('progress')
  progress.max = max
  progress.value = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0
  progress.setAttribute('aria-label', label)
  caption.append(element(doc, 'span', '', label), element(doc, 'span', '', progress.value + ' / ' + max))
  node.append(caption, progress)
  return node
}
export { createBadge, createCard, createMetric, createProgress, createText }
