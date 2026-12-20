import { loadPreferences, state } from '../core/preferences.js'
import { modal } from '../settings/preferences-panel.js'
import { toast } from '../ui/notifications.js'
import { captureShortcutRevision } from './shortcut-revision.js'

function guardShortcutDialog(form) {
  const current = captureShortcutRevision(() => state.links, () => loadPreferences().links)
  return () => {
    if (!form.isConnected || !modal.open) return false
    if (current()) return true
    modal.close()
    toast('changed')
    return false
  }
}
export { guardShortcutDialog }
