// Network work lives in the new-tab / standalone page. Remote media is never
// passed straight to DOM elements.
import { nasaCandidates, validNasaMedia } from './nasa-catalog.js'
import { dailyCredit, validDailyImage } from './nasa-daily.js'

const Nature = (() => {
  const categories = [
    'forests',
    'mountains',
    'landscapes',
    'waterfalls',
    'coasts',
    'sunrises',
    'sunsets',
    'lakes',
    'islands',
    'beaches',
  ]
  function shuffle(items) {
    for (let n = items.length; n > 1; n--) {
      const i = crypto.getRandomValues(new Uint32Array(1))[0] % n
      ;[items[i], items[n - 1]] = [items[n - 1], items[i]]
    }
    return items
  }
  async function bytes(url, type, max, deadline, signal) {
    const ctrl = new AbortController()
    const delay = Math.min(11000, deadline - Date.now())
    if (delay <= 0) throw Error('timeout')
    if (signal?.aborted) throw signal.reason
    const abort = () => ctrl.abort()
    signal?.addEventListener('abort', abort, {once: true})
    const timeout = setTimeout(abort, delay)
    try {
      const res = await fetch(url, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: ctrl.signal,
        cache: 'no-store',
      })
      if (
        !res.ok || res.redirected || !res.body ||
        res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== type ||
        Number(res.headers.get('content-length')) > max
      )
        throw Error('response')
      const reader = res.body.getReader(),
        chunks = []
      let size = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.length
        if (size > max || chunks.length >= 8192) throw Error('budget')
        chunks.push(value)
      }
      const data = new Uint8Array(size)
      let offset = 0
      for (const chunk of chunks) {
        data.set(chunk, offset)
        offset += chunk.length
      }
      return data
    } finally {
      signal?.removeEventListener('abort', abort)
      clearTimeout(timeout)
      ctrl.abort()
    }
  }
  async function query(params, deadline) {
    const u = new URL('https://commons.wikimedia.org/w/api.php')
    u.search = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: 2,
      origin: '*',
      ...params,
    })
    const data = await bytes(u, 'application/json', 256 * 1024, deadline)
    const result = JSON.parse(new TextDecoder().decode(data))
    if (!result.query) throw Error('api')
    return result
  }
  const clean = (s) =>
    String(s ?? '')
      .slice(0, 4000)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  function preview(page, width) {
    const info = page.imageinfo?.[0],
      m = info?.extmetadata
    if (info?.mime !== 'image/jpeg' || !info.thumburl || !m || !Number.isSafeInteger(page.pageid)) return
    const { thumbwidth: w, thumbheight: h } = info
    if (w !== width || !Number.isInteger(h) || h < w * 0.29 || h > w * 0.78) return
    const u = new URL(info.thumburl)
    if (
      !['https://thumb.wikimedia.org', 'https://upload.wikimedia.org'].includes(u.origin) ||
      u.username ||
      u.password ||
      !/^\/wikipedia\/commons\/thumb\/[a-f0-9]\/[a-f0-9]{2}\/[^/]+\/(960|1920)px-[^/]+\.jpe?g$/i.test(
        u.pathname,
      )
    )
      return
    const license = clean(m.LicenseShortName?.value)
    const author = clean(m.Artist?.value)
    if (
      !author ||
      author.length > 220 ||
      !/^(Public domain|CC0|CC BY(-SA)? [1-4]\.0|CC BY(-SA)? 2\.5)$/.test(license)
    )
      return
    const licenseUrl = (m.LicenseUrl?.value || '').replace(/^http:/, 'https:')
    if (
      license.startsWith('CC BY') &&
      !/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/[1-4]\.[05]\/(?:[a-z-]{2,10}\/?)?$|^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/[1-4]\.[05]$/.test(
        licenseUrl,
      )
    )
      return
    return {
      id: page.pageid,
      src: u.origin + u.pathname,
      w,
      h,
      author,
      license,
      licenseUrl: license.startsWith('CC BY')
        ? licenseUrl
        : license === 'CC0'
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : '',
      title: clean(page.title)
        .replace(/^File:|\.jpe?g$/gi, '')
        .slice(0, 255),
    }
  }
  // Only bounded baseline or progressive JPEG thumbnails. Verify frame dimensions before decoding.
  function checkFrame(a, w, h, portrait = false) {
    const word = (i) => a[i] * 256 + a[i + 1]
    if (word(0) !== 0xffd8 || word(a.length - 2) !== 0xffd9 || a.length < 20) throw Error('jpeg')
    let p = 2
    for (let j = 0; j < 128 && p < Math.min(a.length - 10, 131072); j++) {
      if (a[p++] !== 255) break
      while (a[p] === 255 && p < 131072) p++
      const marker = a[p++],
        size = word(p)
      if (size < 2 || p + size > a.length) break
      if (marker === 192 || marker === 194) {
        const h0 = word(p + 3), w0 = word(p + 5)
        if (
          a[p + 2] === 8 &&
          [1, 3].includes(a[p + 7]) &&
          size === 8 + 3 * a[p + 7] &&
          (!w || w0 === w) &&
          (!h || Math.abs(h0 - h) <= 1) &&
          (portrait
            ? w0 >= 320 && w0 <= 1440 && h0 >= 160 && h0 <= 1024
            : w0 >= 480 && w0 <= 2048 && h0 >= w0 * 0.29 && h0 <= w0 * 0.82)
        )
          return {w: w0, h: h0}
        break
      }
      if (!((marker >= 224 && marker <= 239) || [254, 219, 196, 221].includes(marker))) break
      p += size
    }
    throw Error('frame')
  }
  function extract(bitmap) {
    const sample = new OffscreenCanvas(48, 32).getContext('2d', { willReadFrequently: true })
    sample.drawImage(bitmap, 0, 0, 48, 32)
    const px = sample.getImageData(0, 0, 48, 32).data,
      bins = new Map()
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i],
        g = px[i + 1],
        b = px[i + 2],
        key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
      const bin = bins.get(key) ?? [0, 0, 0, 0]
      bin[0] += r
      bin[1] += g
      bin[2] += b
      bin[3]++
      bins.set(key, bin)
    }
    let best = -1,
      seed
    for (const [r, g, b, n] of bins.values()) {
      const rgb = [r, g, b].map((x) => Math.round(x / n)),
        hi = Math.max(...rgb),
        lo = Math.min(...rgb)
      const score = Math.pow(n, 0.68) * (10 + hi - lo) * (1 - (0.88 * Math.abs(hi + lo - 255)) / 255)
      if (score > best) {
        best = score
        seed = '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('')
      }
    }
    return seed
  }
  async function normalize({ src, w, h, ...credit }, deadline, portrait = false) {
    const data = await bytes(src, 'image/jpeg', 4 * 1024 * 1024, deadline)
    // NASA can regenerate curated thumbnails. Check their actual bounded
    // dimensions from the JPEG frame header, allowing metadata to be approximate.
    const nasa = portrait || validNasaMedia(src, 'image/jpeg')
    ;({ w, h } = checkFrame(data, nasa ? undefined : w, nasa ? undefined : h, portrait))
    const frame = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }))
    try {
      if (frame.width !== w || frame.height !== h) throw Error('geometry')
      const seed = extract(frame),
        canvas = new OffscreenCanvas(w, h)
      canvas.getContext('2d', { alpha: false }).drawImage(frame, 0, 0)
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.87 })
      if (blob.size > 4194304) throw Error('storage')
      return { ...credit, seed, blob, w, h }
    } finally {
      frame.close()
    }
  }
  async function plants(exclude, eco, deadline) {
    const params = new URLSearchParams({
      quality_grade: 'research',
      photos: true,
      photo_license: 'cc0,cc-by',
      iconic_taxa: 'Plantae',
      order_by: 'random',
      per_page: 15,
      fields:
        'id,taxon.name,photos.id,photos.url,photos.attribution,photos.license_code,photos.original_dimensions.width,photos.original_dimensions.height',
      page: 1 + Math.floor(Math.random() * 100),
    })
    const raw = await bytes(
      'https://api.inaturalist.org/v2/observations?' + params,
      'application/json',
      262144,
      deadline,
    )
    const choices = []
    for (const o of JSON.parse(new TextDecoder().decode(raw)).results) {
      for (const photo of o.photos || []) {
        const { width, height } = photo.original_dimensions || {},
          id = 'n' + photo.id
        if (
          !Number.isSafeInteger(photo.id) ||
          !['cc0', 'cc-by'].includes(photo.license_code) ||
          exclude.includes(id) ||
          !Number.isInteger(width) ||
          !Number.isInteger(height) ||
          width < 700 ||
          width > 2048 ||
          height < 0.3 * width ||
          height > 0.81 * width
        )
          continue
        const prefix = 'https://inaturalist-open-data.s3.amazonaws.com/photos/' + photo.id + '/'
        if (!['square.jpg', 'square.jpeg'].some((n) => photo.url === prefix + n)) continue
        const w = eco ? Math.min(1024, width) : width
        choices.push({
          id,
          src: photo.url.replace('/square.', eco ? '/large.' : '/original.'),
          w,
          h: Math.round((height * w) / width),
          title: clean(o.taxon?.name) || 'Plantae',
          author: clean(photo.attribution).slice(0, 240),
          license: photo.license_code === 'cc0' ? 'CC0' : 'CC BY',
          licenseUrl: 'https://www.inaturalist.org/photos/' + photo.id,
        })
      }
    }
    for (const item of shuffle(choices).slice(0, 3)) {
      try {
        return await normalize(item, deadline)
      } catch {}
    }
    throw Error('empty')
  }
  function dailyPhoto(meta) {
    if (!dailyCredit(meta) || !validDailyImage(meta.src)) throw Error('NASA daily source')
    return normalize(meta,Date.now()+7000,true)
  }
  async function nasaPhotos(exclude, config) {
    const deadline = Date.now() + 15000
    const tried = new Set()
    // When an unseen image has gone offline, try another known-good candidate
    // without restarting the timer or re-showing the last successful scene.
    for (const history of [exclude, exclude.slice(0, 1)]) {
      for (const options of nasaCandidates(history, config.quality, config.nasaClips, config.standalone)) {
        for (const item of shuffle(options)) {
          if (tried.has(item.id) || !validNasaMedia(item.src, 'image/jpeg')) continue
          if (tried.size >= 4 || Date.now() >= deadline) throw Error('NASA photo unavailable')
          tried.add(item.id)
          try { return await normalize(item, deadline) } catch {}
        }
      }
    }
    throw Error('NASA photo unavailable')
  }
  async function nasaClip(url, signal) {
    if (!validNasaMedia(url, 'video/mp4')) throw Error('NASA source')
    const data = await bytes(url, 'video/mp4', 8 * 1024 * 1024, Date.now() + 10000, signal)
    // The expected variant is an MP4, not a webpage or playlist.
    if (data.length < 24 || String.fromCharCode(...data.subarray(4, 8)) !== 'ftyp') throw Error('MP4')
    return new Blob([data], {type: 'video/mp4'})
  }
  async function random(exclude, config) {
    if (config.source === 'nasa') return nasaPhotos(exclude, config)
    const eco = config.quality === 'eco',
      width = eco ? 960 : 1920
    if (config.source === 'inat') return plants(exclude, eco, Date.now() + 22500)

    const deadline = Date.now() + 22500
    let attempts = 0
    for (const category of shuffle([...categories]).slice(0, 3)) {
      let cursor = {},
        members = []
      for (let i = 0; i < 4; i++) {
        const batch = await query(
          {
            list: 'categorymembers',
            cmtitle: 'Category:Featured pictures of ' + category,
            cmtype: 'file',
            cmlimit: 500,
            ...cursor,
          },
          deadline,
        )
        members.push(...batch.query.categorymembers)
        if (!batch.continue?.cmcontinue) break
        cursor = { cmcontinue: batch.continue.cmcontinue, continue: batch.continue.continue }
      }
      const ids = shuffle(
        members.filter(
          (p) =>
            Number.isSafeInteger(p.pageid) &&
            !exclude.includes(p.pageid) &&
            /\.jpe?g$/i.test(p.title) &&
            !/(kitesurf|surfer|factory|oil refinery|windmill|power station|power plant|urban|crowd|highway|fence|industrial|cityscape|building|people|portrait|village|church|castle|skyline|temple|tower|lamp post|cathedral|lighthouse|train station)/i.test(
              p.title,
            ),
        ),
      )
        .slice(0, 9)
        .map((p) => p.pageid)
      if (!ids.length) continue
      const meta = await query(
        {
          pageids: ids.join('|'),
          prop: 'imageinfo',
          iiprop: 'url|size|mime|extmetadata',
          iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
          iiurlwidth: width,
        },
        deadline,
      )
      for (const p of shuffle(meta.query.pages)) {
        try {
          if (!ids.includes(p.pageid)) continue
          const item = preview(p, width)
          if (!item) continue
          attempts++
          return await normalize(item, deadline)
        } catch {
          if (attempts >= 3 || Date.now() >= deadline) throw Error('unavailable')
        }
      }
    }
    throw Error('empty')
  }
  let opened
  function database() {
    return (opened ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('nature-v3', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('photos')
      req.onsuccess = () => resolve(req.result)
      req.onerror = req.onblocked = () => reject(Error('cache'))
    }))
  }
  // Selection and promotion share one transaction, even across simultaneous tabs.
  async function transaction(key, operation) {
    const db = await database()
    return new Promise((resolve, reject) => {
      const tx = db.transaction('photos', 'readwrite'),
        s = tx.objectStore('photos'),
        r = s.get(key)
      let result
      r.onsuccess = () => {
        result = operation(r.result, s)
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(Error('cache'))
    })
  }
  const get = (key) => transaction(key, (v) => v)
  const pin = (item) =>
    transaction('pin', (_, s) => {
      if (item) s.put(item, 'pin')
      else s.delete('pin')
    })
  async function take(pinned, onlyNext = false, skip = null) {
    if (pinned) {
      const held = await get('pin')
      if (held?.id === pinned) return held
    }
    const hit = await transaction('next', (v, s) => {
      if (!v) return null
      s.delete('next')
      if (v.id === skip) return null
      s.put(v, 'current')
      return v
    })
    return hit || (!onlyNext && (await get('current'))) || null
  }

  const clear = (all, epoch) =>
    transaction('epoch', (_, s) => {
      if (all) s.clear()
      else s.delete('next')
      s.put(epoch, 'epoch')
    })
  const remember = (id) =>
    transaction('recent', (v, s) => {
      const history = Array.isArray(v) ? v : []
      s.put([...new Set([id, ...history])].slice(0, 60), 'recent')
    })
  const putDaily = (item, epoch) => transaction('epoch', (v, s) => {
    if ((v || 0) === epoch) s.put(item, 'apod')
  })
  const put = (item, epoch) =>
    transaction('epoch', (v, s) => {
      if ((v || 0) === epoch) s.put(item, 'current')
    })
  async function produce(config) {
    if (((await get('epoch')) || 0) !== config.epoch || (await get('next'))) return
    const value = await get('recent')
    const history = Array.isArray(value) ? value : []
    const item = await random([...new Set([...(config.excludeScenes || []), ...history])], config)
    await transaction('epoch', (v, s) => {
      if ((v || 0) !== config.epoch) return
      s.put(item, 'next')
      // NASA history is updated on display, not when prefetch happens.
      if (config.source !== 'nasa') s.put([item.id, ...history].slice(0, 60), 'recent')
    })
  }
  function fill(config) {
    return navigator.locks
      ? navigator.locks.request('mg-fill-' + config.epoch, () => produce(config))
      : produce(config)
  }
  return { take, fill, pin, random, get, clear, put, putDaily, dailyPhoto, remember, extract, nasaClip }
})()

export { Nature }
