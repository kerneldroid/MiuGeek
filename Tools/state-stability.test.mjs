import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
const bundle = await build({
  absWorkingDir: root, bundle: true, write: false, format: 'esm',
  stdin: { resolveDir: root, contents: `
    export * from './app/core/persisted-preferences.js'
    export * from './app/links/shortcut-revision.js'
    export * from './app/notes/draft.js'
  ` },
})
const { normalizeStoredPreferences, cleanShortcuts, captureShortcutRevision, noteDraftStatus } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const defaults = {
  layout: 'auto', mode: 'auto', language: 'auto', harmony: 'expressive', color: '#006c62',
  source: 'commons', quality: 'fine', engine: 'Google', hnMode: 'top', feed: 'activity', repo: '',
  wallpaper: false, clock: true, notes: false, weather: true, shape: 0, photoVersion: 3,
  pinned: null, epoch: 0, minutes: 25, unit: 'C', tint: 78,
  order: ['weather', 'calendar', 'focus', 'notes'],
  links: [{ url: 'https://example.com/', name: 'Example' }],
  city: { lat: 43.24, lon: 76.89, name: ['Almaty', 'Алматы', '阿拉木图', '阿拉木圖'] },
}

test('valid JSON with malformed preferences restores safe initial values rather than crashing startup', () => {
  const raw = JSON.parse('{"links":null,"city":null,"harmony":"retired","notes":true,"clock":"false","shape":null,"order":[false],"color":"broken","minutes":"25","tint":null,"unknown":true}')
  const prefs = normalizeStoredPreferences(defaults, raw)
  assert.deepEqual(prefs, { ...defaults, notes: true, customWidgets: [] })
  assert.notEqual(prefs.links, defaults.links)
  assert.notEqual(prefs.city, defaults.city)
  assert.deepEqual(normalizeStoredPreferences(defaults, null).order, defaults.order)
})

test('recognized settings, versioned pins, widget order and hidden states survive normalization', () => {
  const widget = { id: 'widget-sample' }
  const raw = {
    layout: 'mobile', mode: 'dark', language: 'zh-TW', harmony: 'calm', color: '#ABC123',
    source: 'inat', quality: 'eco', engine: 'DuckDuckGo', hnMode: 'new', feed: 'releases',
    repo: 'example/project', wallpaper: true, weather: false, clock: false, notes: true,
    shape: 11, minutes: 45, unit: 'F', tint: 140, photoVersion: 3, pinned: 'n12345', epoch: 42,
    order: ['widget-sample', 'notes', 'notes', 'obsolete'], 'widget-sample': false, links: [],
    city: { auto: true, lat: 11, lon: -27, at: 1234 },
  }
  const prefs = normalizeStoredPreferences(defaults, raw, [widget])
  const { 'widget-sample': hidden, customWidgets, order, ...settings } = prefs
  assert.deepEqual(settings, Object.fromEntries(Object.entries({
    ...raw, shape: 3, color: '#abc123', tint: 100,
  }).filter(([key]) => key !== 'widget-sample' && key !== 'order')))
  assert.deepEqual(customWidgets, [widget])
  assert.deepEqual(order, ['widget-sample', 'notes', 'weather', 'calendar', 'focus'])
  assert.equal(hidden, false)
  assert.equal(normalizeStoredPreferences(defaults, { pinned: 42 }).pinned, null)
})

test('damaged shortcut records do not block intact shortcuts or reorder nested folder members', () => {
  assert.deepEqual(cleanShortcuts([
    null, { url: 'not a URL' }, { url: 'https://example.com/one', name: 'First' },
    { name: 'Work', items: [
      { url: 'https://example.org/alpha', name: 'Alpha' }, {},
      { url: 'http://example.org/beta', name: 'Beta' },
    ] },
    { name: 'Empty', items: [null] },
    { url: 'https://example.net/' },
  ]), [
    { url: 'https://example.com/one', name: 'First' },
    { name: 'Work', items: [
      { url: 'https://example.org/alpha', name: 'Alpha' },
      { url: 'http://example.org/beta', name: 'Beta' },
    ] },
    { url: 'https://example.net/', name: 'example.net' },
  ])
})

test('shortcut dialog revisions are invalidated by local reordering or a saved reorder before the event', () => {
  const a = { name: 'First' }, b = { name: 'Second' }
  let live = [a, b]
  let stored = [a, b]
  const running = () => captureShortcutRevision(() => live, () => stored)
  const beforeRemote = running()
  stored = [a, b]
  assert.equal(beforeRemote(), true, 'unrelated updates need not change the snapshot')
  stored = [b, a]
  assert.equal(beforeRemote(), false, 'a reordered storage list blocks a delayed commit')
  const beforeLocal = running()
  live.reverse()
  assert.equal(beforeLocal(), false, 'in-place changes invalidate the original index')
  const beforeReplace = running()
  live = [...live]
  assert.equal(beforeReplace(), false, 'replaced in-memory list invalidates a closed/rebuilt dialog')
})

test('Notes distinguishes already synced, local-only, incoming-only and competing drafts', () => {
  assert.equal(noteDraftStatus('base', 'same', 'same'), 'synchronized')
  assert.equal(noteDraftStatus('base', 'local', 'base'), 'local')
  assert.equal(noteDraftStatus('base', 'base', 'incoming'), 'remote')
  assert.equal(noteDraftStatus('base', 'different', 'incoming'), 'conflict')
  assert.equal(noteDraftStatus('', '', ''), 'synchronized')
})
