import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
const built = await build({absWorkingDir:root,entryPoints:['app/photos/nasa-daily.js'],bundle:true,write:false,format:'esm'})
const { createDailyLoader,dailyCredit,dailyEndpoint,selectDailyMeta,validDailyImage } =
  await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64'))
const current = Date.parse('2026-12-20T15:00:00Z')
const day = 86400000
const nasaArticle = 'https://science.nasa.gov/image-article/apod-2026-december-'
const asset = 'https://assets.science.nasa.gov/content/dam/science/cds/apod/apod/2026/december/Aurora-Photo_3200.jpg'
const resized = 'https://assets.science.nasa.gov/dynamicimage/assets/science/cds/apod/apod/2026/december/Aurora-Photo_3200.jpg?w=1440&h=1024&fit=clip'
const record = (n = 20, overrides = {}) => ({
  date:'2026-12-' + String(n).padStart(2, '0'),post_id:511200+n,title:'Saturn &amp; its rings',
  permalink:nasaArticle+n+'-saturn-rings/',media_type:'image',credit:'NASA, Fermi Mission, Swift Mission',
  copyright:'NASA, Fermi Mission, Swift Mission',hdurl:asset,...overrides,
})
const reply = value => new Response(JSON.stringify(value), {headers:{'content-type':'application/json; charset=UTF-8'}})

test('APOD uses newest eligible still with its original date, bounded JPEG and credited plain text', () => {
  const photo = selectDailyMeta([
    record(19,{title:'An older image'}), record(21,{title:'Tomorrow'}),
    record(20,{credit:'<a>NASA</a>; acknowledgements &#8211; educational team'}),
  ],current)
  assert.deepEqual(photo,{
    id:'nasa-apod:2026-12-20',src:resized,title:'Saturn & its rings',
    author:'NASA; acknowledgements – educational team',dailyDate:'2026-12-20',
    dailyHref:nasaArticle+'20-saturn-rings/',hasVideo:false,
  })
  assert.equal(dailyCredit(photo).href,nasaArticle+'20-saturn-rings/')
  assert.equal(dailyCredit(photo).provider,'NASA Astronomy Picture of the Day')
  assert.equal(dailyCredit(photo).date,'2026-12-20')
  assert.equal(dailyCredit({...photo,id:'nasa-apod:2026-12-19'}),null)
  assert.equal(dailyCredit({...photo,dailyDate:'2026-02-31'}),null)
})

test('APOD avoids videos, unattributed or independent works and skips to the preceding eligible date', () => {
  const result = selectDailyMeta([
    record(20,{copyright:'Independent Photographer'}),
    record(20,{copyright:'NASA and Independent Studio'}),
    record(20,{credit:'Independent Studio',copyright:''}),
    record(20,{media_type:'video'}),
    record(20,{credit:'',copyright:''}),
    record(19,{copyright:'<a>NASA</a>, <a>Fermi Mission</a>; <a>h/t</a>: contributor'}),
  ],current)
  assert.equal(result.dailyDate,'2026-12-19')
  assert.equal(selectDailyMeta([record(5)],current),null)
  assert.equal(selectDailyMeta([record(20,{date:'2026-11-31'})],current),null)
})

test('APOD accepts only linked official article and vetted HTTPS resized JPEG shape', () => {
  assert(validDailyImage(resized))
  assert(!validDailyImage(asset))
  assert(!validDailyImage(resized.replace('1440', '1800')))
  assert(!validDailyImage(resized.replace('assets.science.nasa.gov','media.example.test')))
  assert(!validDailyImage(resized.replace('jpg','mp4')))
  assert.equal(selectDailyMeta([record(20,{permalink:'https://example.test/saturn'})],current),null)
  assert.equal(selectDailyMeta([record(20,{permalink:nasaArticle+'19-saturn-rings/'})],current),null)
  assert.equal(selectDailyMeta([record(20,{hdurl:'https://example.test/photo.jpg'})],current),null)
  assert.equal(selectDailyMeta([record(20,{hdurl:asset.replace('.jpg','.png')})],current),null)
  assert(selectDailyMeta([record(9,{permalink:nasaArticle+'09-saturn-rings/'})],current))
})

test('NASA API is a bounded keyless read, refreshes periodically and retains last good photo on a temporary outage', async () => {
  const load = createDailyLoader()
  const calls = []
  const fetchImpl = (url,opts) => {
    calls.push({url,opts})
    return calls.length === 1 ? reply([record(20)]) : Promise.reject(Error('offline fixture'))
  }
  const first = await load({fetchImpl,now:current})
  const unchanged = await load({fetchImpl,now:current+1000})
  assert.equal(first,unchanged)
  assert.equal(calls.length,1)
  const url = new URL(calls[0].url)
  assert.equal(dailyEndpoint,url.href)
  assert.equal(url.origin,'https://science.nasa.gov')
  assert.equal(url.pathname,'/wp-json/wp/v2/apod-basic')
  assert.deepEqual([...url.searchParams.keys()],['per_page','_fields'])
  assert(!url.searchParams.get('_fields').includes('basic_html'))
  assert.equal(calls[0].opts.method,'GET')
  assert.equal(calls[0].opts.credentials,'omit')
  assert.equal(calls[0].opts.redirect,'error')
  assert.equal(calls[0].opts.referrerPolicy,'no-referrer')
  assert.equal(await load({fetchImpl,now:current+day}),first)
  assert.equal(calls.length,2)
  assert.equal(await load({fetchImpl,now:current+16*day}),null)
})

test('NASA API rejects bytes beyond its budget and never starts work for a pre-cancelled caller',async()=>{
  const load = createDailyLoader()
  let started = 0
  const fetchImpl = () => {++started;return reply({...record(),description:' '.repeat(70*1024)})}
  const control = new AbortController()
  control.abort()
  await assert.rejects(load({fetchImpl,now:current,signal:control.signal}),{name:'AbortError'})
  assert.equal(started,0)
  assert.equal(await load({fetchImpl,now:current}),null)
  assert.equal(started,1)
})

test('concurrent calls share one NASA metadata request but do not start any media download', async () => {
  const load = createDailyLoader()
  let complete, starts=0
  const fetchImpl = url => {
    assert.equal(url,dailyEndpoint)
    starts++
    return new Promise(resolve=>{complete=resolve})
  }
  const a=load({fetchImpl,now:current})
  const b=load({fetchImpl,now:current})
  complete(reply([record()]))
  assert.deepEqual(await a,await b)
  assert.equal(starts,1)
})
