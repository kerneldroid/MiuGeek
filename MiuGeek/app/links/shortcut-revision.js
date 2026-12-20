// Dialogs refer to particular shortcut rows. Never act on their numeric index
// after that list has changed, including before a queued storage event arrives.
function captureShortcutRevision(liveLinks, storedLinks) {
  const live = liveLinks()
  const liveSnapshot = JSON.stringify(live)
  const storedSnapshot = JSON.stringify(storedLinks())
  return () => liveLinks() === live &&
    JSON.stringify(live) === liveSnapshot &&
    JSON.stringify(storedLinks()) === storedSnapshot
}
export { captureShortcutRevision }
