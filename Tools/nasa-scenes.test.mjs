import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeStoredPreferences } from '../MiuGeek/app/core/persisted-preferences.js'
import { nasaCandidates, nasaCredit, nasaVideo, validNasaMedia } from '../MiuGeek/app/photos/nasa-catalog.js'
import { mayPlayNASA } from '../MiuGeek/app/photos/nasa-motion.js'
import { Nature } from '../MiuGeek/app/photos/provider.js'

test('NASA: curated JPEGs and exact provider / path / quality rules', () => {
  const records = nasaCandidates([], 'eco').flat()
  assert.ok(records.length >= 6)
  for (const item of records) {
    assert.ok(validNasaMedia(item.src, 'image/jpeg'))
    assert.ok(!validNasaMedia(item.src, 'video/mp4'))
    assert.ok(item.w <= 1280 && item.h <= 900)
    const credit = nasaCredit(item.id)
    assert.match(credit.href, /^https:\/\/(images|science)\.nasa\.gov\//)
    assert.match(credit.author, /NASA/)
    assert.match(credit.guidance, /^https:\/\/www\.nasa\.gov\//)
  }
  const src = records[0].src
  for (const bad of [
    src.replace('https:', 'http:'),
    src.replace('https://', 'https://user@'),
    src.replace('.gov/', '.gov.attacker.example/'),
    src.replace('.gov/', '.gov:443/'),
    src.replace('~medium', '~orig'),
    src.replace('/image/', '/%69mage/'),
    src + '?download=1', src + '#x',
    'https://www.youtube.com/embed/test',
  ]) assert.equal(validNasaMedia(bad, 'image/jpeg'), false)
})

test('NASA: photo selection cycles, never uses a video path as its poster', () => {
  const all = nasaCandidates([], 'fine').flat()
  const [clips, photos] = nasaCandidates([], 'fine', true)
  assert.ok(clips.length > 0 && photos.length > 0)
  assert.ok(clips.every(clip => nasaVideo(clip.id, 'fine') !== nasaVideo(clip.id, 'eco')))
  assert.ok(photos.every(photo => !nasaVideo(photo.id, 'fine')))
  assert.ok(nasaCandidates(all.map(item => item.id), 'fine').flat().every(item => item.id !== all[0].id))
  assert.ok(nasaCandidates([all[0].id], 'fine').flat().every(item => item.id !== all[0].id))
  assert.equal(nasaVideo('nasa:../attacker', 'fine'), undefined)
  assert.equal(nasaCredit('nasa:fake'), null)
})
test('NASA: opt-in defaults, preference validation, and motion gate', () => {
  const defaults = {source:'commons', nasaClips:false, pinned:null, order:[]}
  const untrusted = normalizeStoredPreferences(defaults, {nasaClips:'true', source:'other', pinned:'nasa:fake', photoVersion:3})
  assert.equal(untrusted.nasaClips, false)
  assert.equal(untrusted.source, 'commons')
  assert.equal(untrusted.pinned, null)
  const valid = normalizeStoredPreferences(defaults, {nasaClips:true, source:'nasa', pinned:'nasa:svs5039', photoVersion:3})
  assert.equal(valid.nasaClips, true)
  assert.equal(valid.source, 'nasa')
  assert.equal(valid.pinned, 'nasa:svs5039')
  const allowed = {enabled:true, motion:true, visible:true, saveData:false}
  assert.equal(mayPlayNASA(allowed), true)
  for (const key of Object.keys(allowed)) assert.equal(mayPlayNASA({...allowed,[key]:!allowed[key]}), false)
})
test('NASA: MP4 fetch rejects unrelated endpoints and invalid, oversized and cancelled responses', async () => {
  const url = nasaVideo('nasa:svs5039', 'eco')
  const originalFetch = globalThis.fetch
  const data = new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109,109,112,52,50])
  try {
    let calls = 0
    globalThis.fetch = async (got, options) => {
      calls++
      assert.equal(got, url)
      assert.equal(options.redirect, 'error')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.referrerPolicy, 'no-referrer')
      return new Response(data, {headers:{'Content-Type':'video/mp4'}})
    }
    await assert.rejects(Nature.nasaClip('https://example.net/video.mp4'), /NASA source/)
    assert.equal(calls, 0)
    assert.deepEqual(new Uint8Array(await (await Nature.nasaClip(url)).arrayBuffer()), data)
    globalThis.fetch = async () => new Response(data, {headers:{'Content-Type':'text/html'}})
    await assert.rejects(Nature.nasaClip(url), /response/)
    globalThis.fetch = async () => new Response(data, {headers:{'Content-Type':'video/mp4','Content-Length':'8388609'}})
    await assert.rejects(Nature.nasaClip(url), /response/)
    globalThis.fetch = async () => new Response(new Uint8Array(8388609), {headers:{'Content-Type':'video/mp4'}})
    await assert.rejects(Nature.nasaClip(url), /budget/)
    globalThis.fetch = async () => new Response(new Uint8Array(32), {headers:{'Content-Type':'video/mp4'}})
    await assert.rejects(Nature.nasaClip(url), /MP4/)
    const abort = new AbortController()
    abort.abort(Error('test cancel'))
    await assert.rejects(Nature.nasaClip(url, abort.signal), /test cancel/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('standalone has nine NASA SVS scenes and exhausts the varied set before recycling', () => {
  const local = nasaCandidates([], 'fine', false, true).flat()
  assert.ok(local.length >= 9)
  assert.ok(local.every(item => new URL(item.src).origin === 'https://assets.science.nasa.gov'))
  assert.ok(local.filter(item => !item.hasVideo).length >= 7)
  assert.equal(new Set(local.map(item => item.src)).size, local.length)
  const history = []
  for (let i = 0; i < local.length; i++) {
    const [next] = nasaCandidates(history, 'fine', false, true).flat()
    assert.ok(!history.includes(next.id))
    history.unshift(next.id)
  }
  const oldest = history.at(-1)
  assert.deepEqual(nasaCandidates(history, 'fine', true, true).flat().map(item => item.id), [oldest])
  assert.ok(nasaCandidates([], 'fine').flat().length > local.length)
})
