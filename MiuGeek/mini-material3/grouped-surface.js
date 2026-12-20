// Apply shared contiguous row geometry while keeping the caller's element/semantics.
function groupSurface(element) {
  element.classList.add('m3-grouped-surface')
  return element
}
export { groupSurface }
