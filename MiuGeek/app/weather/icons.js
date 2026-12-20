// Original 32-unit rounded-stroke family. The Material Symbols Rounded influence
// is in the proportions and soft terminals, not in any imported symbol paths.
const weatherCodes = Object.freeze({
  sky: [0], part: [1, 2], overcast: [3], fog: [45, 48],
  drizzle: [51, 53, 55], ice: [56, 57, 66, 67], rain: [61, 63, 65, 80, 81, 82],
  snow: [71, 73, 75, 77, 85, 86], storm: [95, 96, 99],
})
const kindByCode = new Map(Object.entries(weatherCodes).flatMap(([kind, codes]) => codes.map(code => [code, kind])))
function weatherKind(code) { return kindByCode.get(code) || 'unknown' }
function weatherLabel(code) { const kind = weatherKind(code); return kind === 'unknown' ? 'weatherUnknown' : kind }

const path = d => `<path d="${d}"/>`
const accent = svg => `<g class="weather-accent">${svg}</g>`
const cloud = path('M8.4 22.5a4.8 4.8 0 0 1-.2-9.6 7.1 7.1 0 0 1 13.6-1.1 5.4 5.4 0 1 1 2.1 10.7Z')
const raisedCloud = `<g transform="translate(0 -2.6)">${cloud}</g>`
const sideCloud = path('M13.1 25.5a4.4 4.4 0 0 1-.7-8.7 5.9 5.9 0 0 1 11.3-.1 4.5 4.5 0 1 1 .9 8.8Z')
const sun = accent('<circle cx="16" cy="16" r="5.9"/>' +
  path('M16 3.7v3m0 18.6v3M3.7 16h3m18.6 0h3M7.3 7.3l2.1 2.1m13.2 13.2 2.1 2.1m0-17.4-2.1 2.1M9.4 22.6l-2.1 2.1'))
const moon = accent(path('M27.2 20.5A11 11 0 1 1 13 5 8.9 8.9 0 0 0 27.2 20.5Z'))
const partialSun = accent(path('M6.5 16.1a5.15 5.15 0 1 1 7.2-7.2M10.9 3.25v1.6M5.4 5.4l1.2 1.2m-3.2 4.45h1.6m10.4-5.4-1.1 1.1'))
const partialMoon = accent(path('M13.6 13.8A5.6 5.6 0 1 1 8.9 5a4.9 4.9 0 0 0 4.7 8.8Z'))
const icons = Object.freeze({
  // The back cloud stops short of the front outline instead of touching it.
  overcast: accent(path('M4.4 16.5C2.2 15.4 2.2 11.9 4.45 10.45a4.3 4.3 0 0 1 3.4-.62A6.15 6.15 0 0 1 18 7.1'))
    + path('M11.1 25.25a4.6 4.6 0 0 1-.5-9.17 6.2 6.2 0 0 1 11.45-.9h1.7a5.04 5.04 0 0 1 0 10.07Z'),
  fog: raisedCloud + accent(path('M5.5 24.1h21m-18 4.4h15')),
  drizzle: raisedCloud + accent(path('M10.8 24l-1.45 2.2m7.8-1.1-1.45 2.2m7.5-3.3-1.45 2.2')),
  rain: raisedCloud + accent(path('m10.9 24.1-2.65 4.45m9.35-4.45-2.65 4.45m9.35-4.45-2.65 4.45')),
  ice: raisedCloud + accent(path('m10.5 23.6-2.1 4m10.2-3.9v5.2m-2.25-3.9 4.5 2.6m0-2.6-4.5 2.6')),
  snow: raisedCloud + accent(path('M16 22v7.4m-3.2-5.6 6.4 3.75m0-3.75-6.4 3.75')),
  storm: raisedCloud + accent(path('m17.8 21.1-4.5 4.2h4.3l-2.2 4.4 6.3-6h-4.1l1.7-2.6')),
  unknown: cloud + accent(path('M13.5 16.9h5')),
})
function weatherIcon(code, day = true) {
  const kind = weatherKind(code)
  const art = kind === 'sky' ? day ? sun : moon : kind === 'part' ? (day ? partialSun : partialMoon) + sideCloud : icons[kind]
  return `<svg class="weather-glyph" data-weather-kind="${kind}" aria-hidden="true" focusable="false" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`
}
export { weatherIcon, weatherKind, weatherLabel }
