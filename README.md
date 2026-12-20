# MiuGeek

A Material 3-inspired new tab for Chromium. Search, shortcuts, and small utilities in a workspace you can arrange yourself. It only replaces the new-tab page. No account or build is required.

![Desktop new tab showing the search bar, shortcuts, weather, calendar, focus timer, notes, GitHub and Hacker News](docs/media/miugeek-desktop.webp)

## Get it

Download the [latest release](../../releases/latest).

- **Chromium desktop:** Extract the `-Extension.zip` asset. In `chrome://extensions`, enable **Developer mode**, then choose **Load unpacked** and select the extracted folder containing `manifest.json`.
- **Mobile or standalone:** Open the `-Mobile.html` asset in a modern Chromium browser. It is a separate page, not an extension or an automatic new-tab replacement.

Open a new tab and use **Settings** to choose your search engine, theme, photos, and widgets. Use **Edit layout** (the pencil) to rearrange cards, show hidden cards, or import a custom widget.

## What’s inside

- Google or DuckDuckGo search, shortcut folders, and optional suggestions or local recent searches.
- Wikimedia Commons and iNaturalist nature photos, curated NASA stills, NASA Astronomy Picture of the Day, optional NASA background video, and configurable light, dark, and system palettes.
- Weather, calendar, a focus timer, Markdown notes, and opt-in public GitHub and Hacker News cards.
- Declarative JSON widgets with local values or approved public data from GitHub and Open-Meteo.

## Screenshots

| Light theme with custom widget | Settings (Appearance) |
| --- | --- |
| ![Desktop light theme showing built-in cards and a local custom JSON widget](docs/media/miugeek-desktop-light.webp) | ![Settings dialog open on the Appearance tab](docs/media/miugeek-settings.webp) |

| Edit layout mode | Mobile layout |
| --- | --- |
| ![Edit layout mode with card handles, hide buttons, and restore tray](docs/media/miugeek-edit-layout.webp) | <img src="docs/media/miugeek-mobile.webp" width="240" alt="MiuGeek in a narrow mobile browser, showing search and cards"> |

## Documentation

[Install and update](https://github.com/kerneldroid/MiuGeek/wiki/Install) · [Settings and privacy](https://github.com/kerneldroid/MiuGeek/wiki/Settings-and-Privacy) · [Widget API](https://github.com/kerneldroid/MiuGeek/wiki/Widget-API) · [Widget examples](https://github.com/kerneldroid/MiuGeek/wiki/Widget-Examples) · [mini-material3](https://github.com/kerneldroid/MiuGeek/wiki/Mini-Material3)

For development, see [Build and verification](https://github.com/kerneldroid/MiuGeek/wiki/Build). Read the [third-party notices](MiuGeek/NOTICE.md) for bundled assets and upstream design references. MiuGeek is an independent project and is not affiliated with the services it displays.
