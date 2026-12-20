import { readPublicJSON } from '../core/public-json.js'
import { cachedForecast, cleanForecast, cleanPlaces, FRESH_MS, RETAIN_MS } from './data.js'
import { icon, lang, loc, read, root, save, state, t, write } from "../core/preferences.js"
import { decorate } from "../layout/editor.js"
import { sections } from "../settings/sections.js"
import { shapeSVG } from "../theme/shapes.js"
import { btn, cap, heading, show } from "../ui/dialogs.js"
import { fmt, tick } from "../widgets/clock.js"
import { $, esc } from "../../mini-material3/dom.js"
import { groupSurface } from "../../mini-material3/grouped-surface.js"

import { weatherIcon, weatherLabel } from "./icons.js"

let weatherBox
let report,
  weatherError = false,
  fetching = false,
  request,
  locating = false,
  cityDelay,
  cityRequest,
  places = []
const cityName = () =>
  state.city.auto ? t('near') : Array.isArray(state.city.name) ? state.city.name[loc] : state.city.name
const weatherKey = () => [state.city.lat, state.city.lon, state.unit].join('/')
const degree = (x) => Math.round(x) + '°'
function renderWeather() {
  const c = report?.current,
    d = report?.daily
  const name = cityName(),
    status = weatherError ? (c ? t('cached') : t('offline')) : c ? t(weatherLabel(c.weather_code)) : t('wait')
  weatherBox.innerHTML = `<button class="wide" data-do="forecast"><div class="tit">${icon('location_on')}<span>${esc(name)}</span>${icon('arrow_outward')}</div>
 <div class="temp">${c ? degree(c.temperature_2m) : '–°'}<span class="climate">${shapeSVG(3)}${weatherIcon(c?.weather_code, c ? c.is_day === 1 : true)}</span></div>
 <div class="status">${status}${d ? `<small aria-label="${t('dailyHigh')} ${degree(d.temperature_2m_max[0])}, ${t('dailyLow')} ${degree(d.temperature_2m_min[0])}">${icon('arrow_upward')}${degree(d.temperature_2m_max[0])}${icon('arrow_downward')}${degree(d.temperature_2m_min[0])}</small>` : ''}</div></button>`
  if (root.dataset.edit === 'true') decorate(weatherBox)
  if ($('#modal[open] .forecast')) forecast()
}
function restoreForecast(saved) {
  report = cachedForecast(saved,weatherKey())
  weatherError = Boolean(report && Date.now()-report.stamp >= FRESH_MS)
  if (!report) return loadWeather(true)
  renderWeather()
}
function forecast() {
  const c = report?.current,
    d = report?.daily
  show(
    heading('weather') +
      `<div class="forecast">
 <div class="place"><button class="pill" data-do="location">${icon('location_on')}${esc(cityName())}${icon('edit')}</button>${btn('refresh', 'refresh', 'refresh')}</div>
 ${weatherError ? `<p>${t(c ? 'cached' : 'offline')}</p>` : ''}
 ${
   c
     ? `<div class="summary">${weatherIcon(c.weather_code, c.is_day === 1)}<div><strong>${degree(c.temperature_2m) + state.unit}</strong> · ${t(weatherLabel(c.weather_code))}<br>${t('feels')} ${degree(c.apparent_temperature)}</div></div>
 ${d.time.map((s, i) => `<div class="day"><b>${cap(fmt(new Date(s + 'T12:00'), { weekday: 'short', day: 'numeric' }))}</b>${weatherIcon(d.weather_code[i])}<span>${t(weatherLabel(d.weather_code[i]))}</span>${degree(d.temperature_2m_min[i])} / ${degree(d.temperature_2m_max[i])}</div>`).join('')}
 <p>${t('updated')} · ${new Date(report.stamp).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' })}</p>`
     : fetching
       ? `<p>${t('wait')}</p>`
       : ''
 }
 <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo${icon('arrow_outward')}</a></div>`,
  )
}
async function loadWeather(force = false) {
  const key = weatherKey(),
    saved = read('forecast', null)
  if (!state.weather) {
    request?.abort()
    request = null
    fetching = false
    return
  }
  if (!report || report.key !== key || Date.now()-report.stamp > RETAIN_MS) {
    report = cachedForecast(saved,key)
    weatherError = false
  }
  if (report && Date.now() - report.stamp >= FRESH_MS) weatherError = true
  renderWeather()
  if (!force && report && Date.now() - report.stamp < FRESH_MS) return
  if (fetching && request.key === key) return
  request?.abort()
  const ctrl = (request = new AbortController())
  ctrl.key = key
  fetching = true
  const params = new URLSearchParams({
    latitude: state.city.lat,
    longitude: state.city.lon,
    timezone: 'auto',
    models: 'best_match',
    forecast_days: 5,
    temperature_unit: state.unit === 'F' ? 'fahrenheit' : 'celsius',
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    daily: 'weather_code,temperature_2m_min,temperature_2m_max',
  })
  try {
    const signal = AbortSignal.any([ctrl.signal, AbortSignal.timeout(8000)])
    const r = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
      credentials: 'omit', redirect:'error', referrerPolicy:'no-referrer', signal,
    })
    const next = cleanForecast(await readPublicJSON(r,{maxBytes:64*1024,signal}),key,Date.now())
    if (!next) throw Error('Weather response shape')
    if (!state.weather || key !== weatherKey() || ctrl.signal.aborted) return
    report = next
    write('forecast', report)
    weatherError = false
  } catch {
    if (!ctrl.signal.aborted && request === ctrl && key === weatherKey()) weatherError = true
  } finally {
    if (request === ctrl) {
      fetching = false
      renderWeather()
    }
  }
}
function locationDialog() {
  show(
    heading('location') +
      `<div class="location"><label class="field">${icon('search')}<input type="search" id="city" placeholder="${t('city')}" aria-label="${t('city')}" autocomplete="off"></label><div id="places" aria-live="polite"></div>
 <button data-do="locate" class="pill">${icon('my_location')}${t('locate')}</button><p>${t('geoHint')}</p>
 <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo · GeoNames${icon('arrow_outward')}</a></div>`,
  )
  clearTimeout(cityDelay)
  cityRequest?.abort()
  places = []
  const input = $('#city'),
    results = groupSurface($('#places'))
  input.oninput = () => {
    clearTimeout(cityDelay)
    cityRequest?.abort()
    const s = input.value.trim().slice(0,100)
    places = []
    results.textContent = ''
    if (s.length < 2) return
    const ctrl = (cityRequest = new AbortController())
    cityDelay = setTimeout(async () => {
      if (ctrl.signal.aborted || $('#modal[open] #places') !== results) return
      results.textContent = t('wait')
      try {
        const signal = AbortSignal.any([ctrl.signal, AbortSignal.timeout(7000)])
        const r = await fetch(
          'https://geocoding-api.open-meteo.com/v1/search?' +
            new URLSearchParams({ name: s, count: 6, language: lang.split('-')[0] }),
          { signal, credentials: 'omit', redirect:'error', referrerPolicy:'no-referrer' },
        )
        const data = await readPublicJSON(r,{maxBytes:64*1024,signal})
        if (ctrl.signal.aborted || $('#modal[open] #places') !== results) return
        places = cleanPlaces(data)
        results.innerHTML =
          places
            .map(
              (x, i) =>
                `<button type="button" data-do="place" data-i="${i}">${esc([x.name, x.admin1, x.country].filter(Boolean).join(', '))}</button>`,
            )
            .join('') || t('empty')
      } catch {
        if (!ctrl.signal.aborted) results.textContent = t('network')
      }
    }, 300)
  }
}
function selectCity(city) {
  save('city', city)
  $('#modal').close()
  if ($('#settings').open) sections()
  loadWeather()
}
async function locate() {
  if (locating) return
  locating = true
  const previous = state.city
  const out = $('#places')
  if (out) out.textContent = t('wait')
  try {
    // Ask through the browser on explicit use, without an extension-wide location grant.
    const { coords: c } = await new Promise((res, rej) =>
      navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000, maximumAge: 600000 }),
    )
    if (
      root.dataset.edit !== 'true' &&
      previous === state.city &&
      $('#modal[open] #places') === out
    )
      selectCity(
        { auto: true, lat: +c.latitude.toFixed(2), lon: +c.longitude.toFixed(2), at: Date.now() },
      )
  } catch {
    if (out) out.textContent = t('geo')
  } finally {
    locating = false
  }
}
function initForecast() {
  weatherBox = $('#weather')
  loadWeather()
  setInterval(() => {
    if (!document.hidden) loadWeather()
  }, FRESH_MS)
  document.addEventListener('visibilitychange', () => {
    tick()
    if (!document.hidden) loadWeather()
  })
  window.addEventListener('online', () => loadWeather())
}

export { cityName, forecast, initForecast, loadWeather, locate, locationDialog, places, restoreForecast, selectCity, weatherKey }
