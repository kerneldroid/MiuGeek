import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../MiuGeek/',import.meta.url))
const bundled=await build({absWorkingDir:root,entryPoints:['app/hacker-news/api.js'],bundle:true,write:false,format:'esm'})
const api=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].contents).toString('base64'))
const result = data => new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
const story = (id, overrides = {}) => ({
  id,type:'story',title:'Sample article '+id,url:'https://example.org/post/'+id,descendants:12,score:35,...overrides,
})
test('HN keeps ranking, reads limited public requests and never sends credentials',async()=>{
  const urls=[],opts=[]
  let concurrent=0,peak=0
  const mock=async(url,options)=>{
    urls.push(url);opts.push(options)
    if(url.endsWith('/topstories.json')) return result([10,20,30,40,50,60,70])
    const id=Number(url.match(/item\/(\d+)/)[1])
    concurrent++;peak=Math.max(peak,concurrent)
    await new Promise(r=>setTimeout(r,20-(id%3)*5))
    concurrent--
    return result(story(id))
  }
  const feed=await api.loadStories('top',{fetchImpl:mock})
  assert.deepEqual(feed.stories.map(s=>s.id),[10,20,30,40])
  assert.equal(peak,3)
  assert.equal(urls.length,7)
  assert(urls.every(u=>u.startsWith('https://hacker-news.firebaseio.com/v0/')))
  assert(opts.every(x=>x.method==='GET' && x.credentials==='omit' && x.mode==='cors' && x.redirect==='error' && x.referrerPolicy==='no-referrer'))
})
test('HN skips jobs, deleted entries, invalid IDs and scans no more than twelve items',async()=>{
  let itemCalls=0
  const mock=async url=>{
    if(url.endsWith('/newstories.json'))return result([0,'2',-5,1,1,...Array.from({length:22},(_,i)=>i+2)])
    itemCalls++
    const id=Number(url.match(/item\/(\d+)/)[1])
    return result(story(id,{type:id%2?'job':'story',deleted:id%2===0}))
  }
  assert.deepEqual((await api.loadStories('new',{fetchImpl:mock})).stories,[])
  assert.equal(itemCalls,12)
})
test('HN clean links and plain-text titles preserve actionable discussion',()=>{
  const row=api.storyFromItem(story(13,{head:'ignore',title:'Tea &amp; music &lt;b&gt; &euro; &#x2605;',url:'mailto:hello@fixture.invalid'}),13)
  assert.equal(row.title,'Tea & music <b> &euro; ★')
  assert.equal(row.url,null)
  assert.equal(api.discussionURL(row.id),'https://news.ycombinator.com/item?id=13')
  assert.equal(api.storyURL('http://fixture.invalid/open'),'http://fixture.invalid/open')
  assert.equal(api.storyURL('https://user:password@fixture.invalid/'),null)
  assert.equal(api.storyURL('//fixture.invalid/unsafe'),null)
  assert.equal(api.storyFromItem(story(14),13),null)
})
test('HN handles valid empty lists, invalid media, outages, and oversized responses distinctly',async()=>{
  const empty=await api.loadStories('top',{fetchImpl:async()=>result([])})
  assert.deepEqual(empty.stories,[])
  await assert.rejects(api.loadStories('top',{fetchImpl:async()=>new Response('[]',{headers:{'Content-Type':'text/html'}})}),/unexpected/)
  await assert.rejects(api.loadStories('top',{fetchImpl:async()=>result('a'.repeat(70000))}),/too large/)
  await assert.rejects(api.loadStories('top',{fetchImpl:async()=>new Response('{}',{status:503})}),/failed/)
  await assert.rejects(api.loadStories('top',{fetchImpl:async url=>url.includes('topstories')?result([2]):new Response('{}',{status:503})}),/unavailable/)
})
test('HN keeps partial arrivals ranked, revalidates cached rows and expires old or future snapshots',async()=>{
  const feed=await api.loadStories('top',{fetchImpl:async url=>{
    if(url.includes('topstories'))return result([1,2,3,4])
    const id=Number(url.match(/item\/(\d+)/)[1])
    return id===2 ? new Response('{}',{status:503}) : result(story(id))
  }})
  assert.equal(feed.partial,true)
  assert.deepEqual(feed.stories.map(x=>x.id),[1,3,4])
  assert.deepEqual(api.cleanCached(feed),feed)
  assert.equal(api.cleanCached({...feed,time:Date.now()-7*3600000}),null)
  assert.equal(api.cleanCached({...feed,time:Date.now()+3600000}),null)
  const records=api.cleanCached({...feed,stories:[{...feed.stories[0],url:'data:text/plain,invalid'},feed.stories[0]]})
  assert.equal(records.stories[0].url,null)
  assert.equal(records.stories.length,1)
})
test('HN cancellation stops scheduling and does not turn an aborted request into an empty feed',async()=>{
  const control=new AbortController()
  let calls=0
  const mock=async()=>{
    calls++
    if(calls===1) return result([1,2,3,4,5,6,7])
    control.abort(new Error('test cancellation'))
    return result(story(calls-1))
  }
  await assert.rejects(api.loadStories('top',{signal:control.signal,fetchImpl:mock}),/test cancellation/)
  assert(calls<=4)
})

test('HN keeps a fuller recent snapshot during a partial outage, not a full successful refresh',()=>{
  const now=Date.now()
  const rows=[1,2,3].map(id=>api.storyFromItem(story(id),id))
  const saved={version:1,time:now-1000,stories:rows,partial:false}
  const partial={version:1,time:now,stories:rows.slice(0,1),partial:true}
  assert.equal(api.shouldKeepStories(saved,partial,now),true)
  assert.equal(api.shouldKeepStories(saved,{...partial,partial:false},now),false)
  assert.equal(api.shouldKeepStories({...saved,time:now-8*3600000},partial,now),false)
})
