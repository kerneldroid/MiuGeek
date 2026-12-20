const draggableTile = '#shortcuts [data-kind="link"], #widgets [data-kind="widget"]'

function onDragTile(target) {
  const tile = target?.closest?.(draggableTile)
  return Boolean(tile && !tile.hidden)
}

function suppressDragMenu(editing, target, activeTile, doc, point) {
  if (!editing) return false
  if (onDragTile(target)) return true
  // Android Chromium can retarget the menu to a container during a hold.
  if (activeTile?.isConnected && (target === doc || target === doc.defaultView ||
    target?.contains?.(activeTile))) return true
  // If pointercancel arrived first, recover the actual hit only for a page
  // target with coordinates. Unrelated long-presses keep their usual behavior.
  const pageTarget = target && [doc, doc.defaultView, doc.body, doc.documentElement].includes(target)
  const { clientX: x, clientY: y } = point || {}
  return Boolean(pageTarget && Number.isFinite(x) && Number.isFinite(y) &&
    (x !== 0 || y !== 0) && onDragTile(doc.elementFromPoint?.(x, y)))
}

export { suppressDragMenu }
