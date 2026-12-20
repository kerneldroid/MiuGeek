// The page is ready before module scripts execute. Install listeners, then start services.
import { initWidgetCards } from "./custom-widgets/cards.js"
import { initWidgetManager } from "./custom-widgets/manager.js"
import { initScene } from "./photos/scene.js"
import { initPreferences } from "./core/preferences.js"
import { initShapes } from "./theme/shapes.js"
import { initNotifications } from "./ui/notifications.js"
import { initFocusProgress } from "./widgets/focus-progress.js"
import { initOverflow } from "./layout/overflow.js"
import { initSiteIcons } from "./links/site-icons.js"
import { initProviders } from "./search/providers.js"
import { initHackerNews } from "./hacker-news/widget.js"
import { initFeed } from "./github/feed.js"
import { initOmnibox } from "./search/omnibox.js"
import { initClock } from "./widgets/clock.js"
import { initHome } from "./home.js"
import { initSceneScroll } from "./layout/scene-scroll.js"
import { initForecast } from "./weather/forecast.js"
import { initEditor } from "./layout/editor.js"
import { initPreferencesPanel } from "./settings/preferences-panel.js"
import { initActions } from "./settings/actions.js"

initScene()
initPreferences()
initShapes()
initNotifications()
initFocusProgress()
initOverflow()
initSiteIcons()
initProviders()
initFeed()
initHackerNews()
initOmnibox()
initClock()
initHome()
initSceneScroll()
initForecast()
initEditor()
initPreferencesPanel()
initActions()
initWidgetManager()
initWidgetCards()
