import { icon, state, t } from "../core/preferences.js"
import { locales } from "../i18n/messages.js"
import { row } from "./controls.js"
import { $, bindSelectMenu, selectMenu } from "../../mini-material3/index.js"

function languagePicker() {
  const names = [t('auto'), 'English', 'Русский', '简体中文', '繁體中文']
  const options = ['auto', ...locales].map((value, i) => ({ value, label: names[i] }))
  return row('language', selectMenu({ id: 'languages', triggerId: 'lang', label: t('language'),
    value: state.language, options, action: 'languageChoice', selectedIcon: icon('check') }))
}
function bindLanguagePicker() { bindSelectMenu($('#lang'), $('#languages')) }
export { bindLanguagePicker, languagePicker }
