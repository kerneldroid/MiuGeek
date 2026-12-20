function noteDraftStatus(base, draft, saved) {
  if (draft === saved) return 'synchronized'
  if (base === saved) return 'local'
  return base === draft ? 'remote' : 'conflict'
}
export { noteDraftStatus }
