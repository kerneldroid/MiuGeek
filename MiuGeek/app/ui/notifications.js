import { icon, state, t } from "../core/preferences.js"
import { changePhoto, failed } from "../photos/scene.js"
import { $ } from "../../mini-material3/dom.js"
import { createSnackbar } from "../../mini-material3/snackbar.js"

let toast

function initNotifications() {
  toast = createSnackbar({
    bar: $('#toast'), closeIcon: icon('close'),
    host: () => $('#modal[open]') || $('#settings[open]') || document.body,
    describe: key => ({
      text: t(key === 'photoError' ? 'snackPhoto' : key), closeLabel: t('close'),
      action: key === 'photoError' ? { label: t('snackRetry'), run: () => { if (state.art && failed) changePhoto() } } : null,
    }),
  })
}

export { initNotifications, toast }
