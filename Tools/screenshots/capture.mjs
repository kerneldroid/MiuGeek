import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const output = resolve(process.argv[2] ?? join(repo, 'docs/media'))
const temp = await mkdtemp(join(tmpdir(), 'miugeek-screenshots-'))
const origin = 'https://miugeek-preview.invalid'
const clock = '2026-09-16T09:41:00.000Z'
const timestamp = Date.parse(clock)
const art = await readFile(new URL('./hero.svg', import.meta.url), 'utf8')
const localWidget = JSON.parse(await readFile(join(repo, 'Tools/fixtures/widget-examples/local.json'), 'utf8'))
const notes = '# Today\n\n- [x] Sketch the dashboard\n- [ ] Review the color palette\n- [ ] Publish the changelog'
const baseOrder = ['weather', 'calendar', 'focus', 'notes', 'github', 'hackerNews']

const formats = [
  { file: 'miugeek-desktop.webp', layout: 'desktop', width: 1440, height: 960, scheme: 'dark', accent: '#2d6b98', mode: 'home' },
  { file: 'miugeek-desktop-light.webp', layout: 'desktop', width: 1440, height: 960, scheme: 'light', accent: '#27756b', mode: 'home', customWidget: true },
  { file: 'miugeek-settings.webp', layout: 'desktop', width: 1440, height: 960, scheme: 'dark', accent: '#2d6b98', mode: 'settings' },
  { file: 'miugeek-edit-layout.webp', layout: 'desktop', width: 1440, height: 960, scheme: 'light', accent: '#27756b', mode: 'edit', customWidget: true },
  { file: 'miugeek-mobile.webp', layout: 'mobile', width: 390, height: 844, scheme: 'light', accent: '#27756b', mode: 'home' },
]
let browser

function configuration({ layout, scheme, accent, customWidget }) {
  const order = customWidget ? [...baseOrder, localWidget.id] : [...baseOrder]
  const state = {
    art: true, source: 'commons', quality: 'fine', disk: true, prefetch: false, pinned: 73501, photoVersion: 3, wallpaper: false,
    layout, mode: scheme, motion: false, glass: false, color: accent, tint: 38,
    language: 'en', hours: true, seconds: false, siteIcons: false,
    weather: true, calendar: true, focus: true, github: true, notes: true, hackerNews: true,
    city: { name: 'Berlin', lat: 52.52, lon: 13.41 },
    repo: 'example/startpage-demo', feed: 'releases', hnMode: 'top',
    order,
    ...(customWidget ? { customWidgets: [localWidget], [localWidget.id]: true } : {}),
  }
  return {
    state,
    notes,
    forecast: {
      key:'52.52/13.41/C', stamp:timestamp,
      current:{temperature_2m:19,apparent_temperature:17,weather_code:2,is_day:1},
      daily:{time:['2026-09-16','2026-09-17'],weather_code:[2,3],temperature_2m_min:[12,11],temperature_2m_max:[22,20]},
    },
    github: {
      key:'example/startpage-demo#releases', time:timestamp, stars:640,
      rows:[{kind:'v0.3.1',title:'Initial public release',path:'/releases/latest'}],
    },
    hackerNewsFeed: {
      top:{version:1,time:timestamp,partial:false,stories:[
        {id:101,title:'A Field Guide to Everyday Typography',url:'https://example.org/typography',score:92,comments:18},
        {id:102,title:'Designing Small Offline Tools',url:'https://example.org/offline',score:75,comments:14},
        {id:103,title:'The Geometry of Mountain Ridges',url:'https://example.org/ridges',score:48,comments:8},
      ]},
    },
  }
}

async function capture(format, html) {
  const { file, layout, width, height, scheme, mode, customWidget } = format
  const mobile = layout === 'mobile'
  const fullPage = mode === 'home'
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC',
    colorScheme: scheme, deviceScaleFactor: 1,
  })
  try {
    const blocked = []
    await context.route('**/*', route => {
      const url = route.request().url()
      if (url === origin + '/seed')
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Local screenshot fixture</title><meta charset=utf-8>' })
      if (url === origin + '/newtab')
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
      if (url === origin + '/favicon.ico') return route.fulfill({ status: 204, body: '' })
      blocked.push(url)
      return route.abort('internetdisconnected')
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.clock.setFixedTime(new Date(clock))
    await page.goto(origin + '/seed')
    await page.evaluate(async ({ config, artwork }) => {
      for (const [key, value] of Object.entries(config)) localStorage.setItem('mg.' + key, JSON.stringify(value))
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork)
      await image.decode()
      const canvas = new OffscreenCanvas(1920, 900)
      canvas.getContext('2d').drawImage(image, 0, 0)
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.96 })
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('nature-v3', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('photos')
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error)
      })
      await new Promise((resolve, reject) => {
        const tx = db.transaction('photos', 'readwrite')
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
        tx.objectStore('photos').put({
          id: 73501, w: 1920, h: 900, blob, quality: 'fine', seed: config.state.color,
          title: 'Mountain lake at first light', author: 'MiuGeek documentation fixture', license: 'Original demo artwork',
        }, 'pin')
      })
      db.close()
    }, {config: configuration(format), artwork: art})
    await page.goto(origin + '/newtab')
    await page.locator('html[data-layout="' + layout + '"]').waitFor({ state: 'attached' })
    await page.locator('#art img').first().waitFor({ state: 'visible' })
    await page.locator('#github .ghLine').first().waitFor({ state: 'visible' })
    await page.locator('#hackerNews .hn-story-title').first().waitFor({ state: 'visible' })
    await page.locator('#weather .temp').filter({hasText:'19°'}).waitFor({state:'visible'})
    if (customWidget) {
      await page.locator('#' + localWidget.id).waitFor({ state: 'visible' })
    }
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('#art img')].map(image => image.decode()))
    })
    if (mode === 'settings') {
      await page.locator('#controls [data-do="settings"]').click()
      await page.locator('#settings[open]').waitFor({ state: 'visible' })
      await page.locator('#settings [data-do="section"][data-key="theme"]').click()
      await page.locator('#settings section[data-section="theme"]').waitFor({ state: 'visible' })
    } else if (mode === 'edit') {
      await page.locator('#controls [data-do="editMode"]').click()
      await page.locator('#editBar:not([hidden])').waitFor({ state: 'visible' })
      await page.locator('html[data-edit="true"]').waitFor({ state: 'attached' })
    }
    assert.deepEqual(errors, [], 'no runtime errors for ' + file)
    assert.deepEqual(blocked, [], 'no requests outside the offline fixture for ' + file)
    const expectedWidgets = customWidget ? [...baseOrder, localWidget.id] : baseOrder
    const geometry = await page.evaluate(() => ({
      width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      visibleWidgets: [...document.querySelectorAll('#widgets > article:not([hidden])')].map(el => el.id),
    }))
    assert.equal(geometry.width, width)
    assert(geometry.scrollWidth <= width, 'unexpected horizontal overflow in ' + file)
    assert.deepEqual(geometry.visibleWidgets, expectedWidgets)
    const png = await page.screenshot({ fullPage, animations: 'disabled', caret: 'hide', scale: 'css' })
    // Chromium's pinned encoder avoids a separate unpinned CLI/codec dependency.
    const encoded = await page.evaluate(async input => {
      const bytes = Uint8Array.from(atob(input), character => character.charCodeAt(0))
      const screenshot = await createImageBitmap(new Blob([bytes], {type:'image/png'}))
      const canvas = document.createElement('canvas')
      canvas.width = screenshot.width
      canvas.height = screenshot.height
      canvas.getContext('2d').drawImage(screenshot, 0, 0)
      screenshot.close()
      return { width: canvas.width, height: canvas.height, source: canvas.toDataURL('image/webp', 0.90) }
    }, png.toString('base64'))
    const data = Buffer.from(encoded.source.replace(/^data:image\/webp;base64,/, ''), 'base64')
    assert.equal(encoded.width, width)
    assert(encoded.height >= height && encoded.height < 2400, 'unexpected page overflow in ' + file)
    assert.equal(data.subarray(0,4).toString(), 'RIFF')
    assert.equal(data.subarray(8,12).toString(), 'WEBP')
    assert(data.length > 12000 && data.length <= 750000, 'WebP outside the expected size budget for ' + file)
    console.log(`${file} · ${encoded.width}×${encoded.height} · ${data.length} bytes`)
    return { file, data }
  } finally {
    await context.close()
  }
}

try {
  const built = join(temp, 'MiuGeek-Mobile.html')
  execFileSync(process.execPath, [join(repo, 'Tools/mobile.mjs'), built], { cwd: repo, stdio: 'inherit' })
  const html = await readFile(built, 'utf8')
  const executablePath = process.env.MIUGEEK_CHROMIUM
  browser = await chromium.launch({
    headless: true, ...(executablePath && { executablePath }),
    args: ['--disable-lcd-text', '--font-render-hinting=none', '--force-color-profile=srgb'],
  })
  console.log('Chromium ' + browser.version() + (executablePath ? ' (explicit local override)' : ' (locked Playwright browser)'))
  const shots = []
  for (const format of formats) shots.push(await capture(format, html))
  // Publish the local files only once all captures pass; never clear the directory.
  await mkdir(output, { recursive: true })
  for (const {file, data} of shots) {
    const part = join(output, '.' + file + '.' + process.pid + '.tmp')
    try {
      await writeFile(part, data, { flag:'wx' })
      await rename(part, join(output, file))
    } finally { await rm(part, { force:true }) }
  }
} finally {
  await browser?.close()
  await rm(temp, {recursive:true,force:true})
}
