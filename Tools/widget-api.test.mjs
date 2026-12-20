import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
async function moduleAt(file, virtual) {
  const opts = virtual ? { stdin: { contents: virtual, resolveDir: root, loader: 'js' } } : { entryPoints: [file] }
  const rendered = await build({ absWorkingDir: root, bundle: true, write: false, format: 'esm', ...opts })
  return import('data:text/javascript;base64,' + Buffer.from(rendered.outputFiles[0].contents).toString('base64'))
}
const api = await moduleAt('widget-api/index.js')
const network = await moduleAt('app/custom-widgets/network.js')
const theme = await moduleAt(null, `export * from './mini-material3/theme.js'`)
const example = async name => api.parseWidget(await readFile(new URL('./fixtures/widget-examples/' + name + '.json', import.meta.url), 'utf8'))
const github = await example('github')
const meteo = await example('open-meteo')
const local = await example('local')
const grouped = await example('grouped')
const json = (object, options) => new Response(JSON.stringify(object), { headers: { 'Content-Type': 'application/json' }, ...options })

test('all shipped JSON examples are valid; local recipe cannot cause fetch', () => {
  assert.equal(local.source, undefined)
  assert.equal(github.version, api.widgetApiVersion)
  assert.equal(meteo.source.kind, 'openMeteo')
  assert.equal(typeof api.readWidgetData, 'undefined')
})
test('grouped layout is optional, strict and uses the shared row geometry', () => {
  assert.equal(local.layout, undefined)
  assert.equal(grouped.layout, 'grouped')
  for (const layout of ['stack', '', null, 1, {}, []])
    assert.throws(() => api.validateWidget({ ...local, layout }), { code: 'widgetBadSchema' })
  const doc = { createElement(tag) {
    const node = { tag, className: '', children: [], dataset: {},
      append(...children) { this.children.push(...children) }, setAttribute() {} }
    node.classList = { add(name) { node.className += ' ' + name } }
    return node
  } }
  const plainBody = api.createWidget(local, { document: doc }).children[1]
  assert.equal(plainBody.className, 'm3-card-body')
  assert.deepEqual(plainBody.children.map(el => el.className), ['m3-chip', 'm3-card-text', 'm3-metric', 'm3-progress'])
  const groupedBody = api.createWidget(grouped, { document: doc }).children[1]
  assert.equal(groupedBody.className, 'm3-card-body m3-grouped-surface')
  assert(groupedBody.children.every(row => row.className === 'm3-card-group-row' && row.children.length === 1))
  assert.deepEqual(groupedBody.children.map(row => row.children[0].className), ['m3-metric', 'm3-metric', 'm3-progress'])
})
test('only bounded provider templates accepted, including properly bounded coordinates', () => {
  for (const source of [
    { url: 'https://example.org/weather.json' }, { kind: 'openMeteo', latitude: 90.01, longitude: 70 },
    { kind: 'openMeteo', latitude: 40, longitude: '50' }, { kind: 'githubRepo', owner: 'team/project', repo: 'repo' },
    { kind: 'githubRepo', owner: 'team', repo: 'repo', headers: {} }, { kind: 'openMeteo', latitude: 10, longitude: 20, query: 'custom' },
  ]) assert.throws(() => api.validateWidget({ ...local, source }))
  assert.equal(api.endpointFor(github.source), 'https://api.github.com/repos/desktop/desktop')
  const address = new URL(api.endpointFor(meteo.source))
  assert.equal(address.origin, 'https://api.open-meteo.com'); assert.equal(address.pathname, '/v1/forecast')
})
test('limits apply to JSON bytes, identifier, item count, path depth and type', () => {
  assert.throws(() => api.parseWidget('☃'.repeat(6000)), { code: 'widgetTooLarge' })
  assert.throws(() => api.validateWidget({ ...local, id: 'clock' }), { code: 'widgetBadSchema' })
  assert.throws(() => api.validateWidget({ ...local, items: Array(9).fill(local.items[0]) }), { code: 'widgetBadSchema' })
  assert.throws(() => api.validateWidget({ ...github, items: [{ type: 'text', value: 'fallback', path: Array(9).fill('field') }] }), { code: 'widgetBadItem' })
  assert.throws(() => api.validateWidget({ ...github, items: [{ type: 'chart', value: 1 }] }), { code: 'widgetBadItem' })
})
test('values cannot read inherited fields, null or object values', () => {
  const item = github.items[1]
  assert.equal(api.resolveWidgetValue(item, { stargazers_count: 42 }), 42)
  assert.equal(api.resolveWidgetValue(item, Object.create({ stargazers_count: 42 })), '—')
  assert.equal(api.resolveWidgetValue(item, { stargazers_count: { value: 42 } }), '—')
  assert.equal(api.resolveWidgetValue(item, { stargazers_count: 'a'.repeat(500) }).length, 240)
})
test('no request without exact approval; matched source uses private read-only fetch policy', async () => {
  let calls = 0
  const fake = (url, options) => {
    calls++
    assert.equal(url, api.endpointFor(github.source)); assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit'); assert.equal(options.redirect, 'error')
    assert.equal(options.referrerPolicy, 'no-referrer')
    return json({ stargazers_count: 123 })
  }
  await assert.rejects(network.readWidgetData(github.source, { fetchImpl: fake }), { code:'widgetNoApproval' })
  await assert.rejects(network.readWidgetData(github.source, { approvedEndpoint: api.endpointFor(meteo.source), fetchImpl: fake }), { code:'widgetNoApproval' })
  assert.equal(calls, 0)
  assert.deepEqual(await network.readWidgetData(github.source, { approvedEndpoint: api.endpointFor(github.source), fetchImpl: fake }), { stargazers_count: 123 })
  assert.equal(calls, 1)
})
test('rejects non-JSON, oversized bodies and unsuccessful endpoints', async () => {
  const options = response => ({ approvedEndpoint: api.endpointFor(github.source), fetchImpl: () => response })
  await assert.rejects(network.readWidgetData(github.source, options(new Response('<p>Not JSON</p>', { headers: {'content-type':'text/html'} }))), { code: 'widgetBadResponse' })
  await assert.rejects(network.readWidgetData(github.source, options(json({ text: 'a'.repeat(network.maxResponseBytes) }))), { code: 'widgetBadResponse' })
  await assert.rejects(network.readWidgetData(github.source, options(json({ message:'unavailable' }, { status:503 }))), { code: 'widgetNetworkError' })
})
test('theme snapshots are immutable, deduplicated and unsubscribable', () => {
  const received = [], stop = theme.subscribeTheme(value => received.push(value))
  const model = { mode:'auto', scheme:'light', systemScheme:'light', source:'accent', seed:'#ff0000', harmony:'expressive', colors:{ primary:'#ff0000' } }
  theme.publishTheme(model); theme.publishTheme(model)
  assert.equal(received.length, 1)
  assert(Object.isFrozen(theme.getTheme())); assert(Object.isFrozen(theme.getTheme().colors))
  assert.notEqual(theme.getTheme().colors, model.colors)
  theme.publishTheme({ ...model, scheme:'dark', systemScheme:'dark' })
  assert.equal(received.length, 2)
  stop(); theme.publishTheme({ ...model, source:'photo' })
  assert.equal(received.length, 2)
  assert.equal(theme.getTheme().source, 'photo')
})

test('consent belongs to the exact normalized recipe and endpoint, including after reload', async () => {
  const { approvalFor, approvalRecord } = await moduleAt('app/custom-widgets/store.js')
  const record = approvalRecord(github)
  const grants = { [github.id]: record }
  assert.equal(approvalFor(api.parseWidget(JSON.stringify(github)), JSON.parse(JSON.stringify(grants))), record.endpoint)
  assert.equal(approvalFor({ ...github, title: 'Another title' }, grants), null)
  assert.equal(approvalFor({ ...github, items: [...github.items].reverse() }, grants), null)
  assert.equal(approvalFor({ ...github, source: meteo.source }, grants), null)
  assert.equal(approvalFor({ ...github, id: local.id }, grants), null)
  assert.equal(approvalFor(github, { [github.id]: record.endpoint }), null)
  assert.equal(approvalFor(local, grants), null)
})

test('direct JavaScript callers receive validation errors for incomplete item or path arrays', () => {
  const sparseItems = new Array(2)
  sparseItems[0] = local.items[0]
  assert.throws(() => api.validateWidget({ ...local, items: sparseItems }), { code: 'widgetBadSchema' })
  const sparsePath = new Array(2)
  sparsePath[0] = 'stargazers_count'
  const item = { ...github.items[1], path: sparsePath }
  assert.throws(() => api.validateWidget({ ...github, items: [item] }), { code: 'widgetBadItem' })
  assert.throws(() => api.endpointFor({ kind: 'githubRepo', owner: ['a'], repo: 'sample' }), { code: 'widgetBadEndpoint' })
})

test('progress falls back on missing, negative or non-numeric remote readings', () => {
  const item = { type: 'progress', label: 'Build', value: 50, path: ['reading'] }
  for (const data of [null, { reading: -1 }, { reading: '20' }, { reading: NaN }])
    assert.equal(api.resolveWidgetValue(item, data), 50)
  assert.equal(api.resolveWidgetValue(item, { reading: 0 }), 0)
  assert.equal(api.resolveWidgetValue(item, { reading: 20 }), 20)
})

test('an already canceled widget request never calls fetch', async () => {
  const cancel = new AbortController()
  cancel.abort()
  let calls = 0
  await assert.rejects(network.readWidgetData(github.source, {
    approvedEndpoint: api.endpointFor(github.source), signal: cancel.signal,
    fetchImpl: () => { calls++; return json({ stargazers_count: 15 }) },
  }), { code: 'widgetNetworkError' })
  assert.equal(calls, 0)
})

test('cancellation while fetching returns a network error without data', async () => {
  const cancel = new AbortController()
  const attempt = network.readWidgetData(github.source, {
    approvedEndpoint: api.endpointFor(github.source), signal: cancel.signal,
    fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) =>
      signal.addEventListener('abort', () => reject(new DOMException('Canceled', 'AbortError')), { once: true })),
  })
  cancel.abort()
  await assert.rejects(attempt, { code: 'widgetNetworkError' })
})

test('unread data is canceled on invalid type or excessive streamed size', async () => {
  const options = response => ({ approvedEndpoint: api.endpointFor(github.source), fetchImpl: () => response })
  const check = async (type, data) => {
    let cancelled = 0
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode(data)) },
      cancel() { ++cancelled },
    })
    const response = new Response(stream, { headers: { 'content-type': type } })
    await assert.rejects(network.readWidgetData(github.source, options(response)), { code: 'widgetBadResponse' })
    assert.equal(cancelled, 1)
    assert.equal(stream.locked, false)
  }
  await check('text/plain', 'Currently unavailable')
  await check('application/json', JSON.stringify({ value: ' '.repeat(network.maxResponseBytes) }))
})

test('UTF-8 is decoded correctly when a multibyte character spans stream chunks', async () => {
  const text = JSON.stringify({ place: 'Алматы' })
  const chunks = [...new TextEncoder().encode(text)].map(byte => Uint8Array.of(byte))
  const response = new Response(new ReadableStream({
    start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close() },
  }), { headers: { 'content-type': 'application/json' } })
  const result = await network.readWidgetData(github.source, {
    approvedEndpoint: api.endpointFor(github.source), fetchImpl: () => response,
  })
  assert.deepEqual(result, { place: 'Алматы' })
})
