import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
async function module(path) {
  const {outputFiles}=await build({absWorkingDir:fileURLToPath(new URL('../MiuGeek',import.meta.url)), entryPoints:[path],format:'esm',write:false})
  return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
}
const [{readPublicJSON},{cachedForecast,cleanForecast,cleanPlaces,RETAIN_MS},{cleanGithubCache}]=await Promise.all([
  'app/core/public-json.js','app/weather/data.js','app/github/data.js',
].map(module))
const bytes=new TextEncoder()
const jsonHeaders={'Content-Type':'application/json'}
test('public JSON parses bounded unicode and rejects a non-JSON response',async()=>{
  assert.deepEqual(await readPublicJSON(new Response('{"city":"Алматы"}',{headers:jsonHeaders}),{maxBytes:40}),{city:'Алматы'})
  await assert.rejects(readPublicJSON(new Response('{}'),{maxBytes:40}),/Unexpected/)
})
test('public JSON cancels its stream as soon as the actual byte budget is exceeded',async()=>{
  let cancelled=false
  const body=new ReadableStream({start(ctrl){ctrl.enqueue(bytes.encode('{"city":"Алматы"}'))},cancel(){cancelled=true}})
  const response=new Response(body,{headers:jsonHeaders})
  await assert.rejects(readPublicJSON(response,{maxBytes:12}),/too large/)
  assert(cancelled)
  assert.equal(response.body.locked,false)
})
test('public JSON cancellation merely releases the stream and returns no partial result',async()=>{
  let cancelled=false
  const ctrl=new AbortController()
  const response=new Response(new ReadableStream({cancel(){cancelled=true}}),{headers:jsonHeaders})
  const pending=readPublicJSON(response,{maxBytes:30,signal:ctrl.signal})
  ctrl.abort(new Error('stop reading'))
  await assert.rejects(pending,/stop reading/)
  assert(cancelled)
  assert.equal(response.body.locked,false)
})
const current={temperature_2m:2,apparent_temperature:0,weather_code:3,is_day:1}
const daily={time:['2026-12-20'],weather_code:[3],temperature_2m_min:[-2],temperature_2m_max:[4]}
const stamp=Date.UTC(2026,11,20)
test('weather normalizes expected fields and refuses incomplete or mismatched cache',()=>{
  const valid=cleanForecast({current,daily,extra:'not stored'},'w',stamp)
  assert.deepEqual(valid,{current,daily,key:'w',stamp})
  assert.equal(cachedForecast(valid,'other',stamp),null)
  assert.equal(cachedForecast({...valid,daily:undefined},'w',stamp),null)
  assert.equal(cachedForecast(valid,'w',stamp+RETAIN_MS+1),null)
  assert.deepEqual(cachedForecast(valid,'w',stamp+2*3600000),valid)
})
test('weather rejects an impossible date, string arrays and incomplete temperatures',()=>{
  assert.equal(cleanForecast({current,daily:{...daily,time:['2026-02-30']}},'w',stamp),null)
  assert.equal(cleanForecast({current,daily:{...daily,temperature_2m_max:'4'}},'w',stamp),null)
  assert.equal(cleanForecast({current:{...current,apparent_temperature:null},daily},'w',stamp),null)
})
test('geocoding ignores incomplete places and does not reuse unexpected properties',()=>{
  const place={name:' Almaty ',latitude:43.24,longitude:76.89,admin1:'',country:'Kazakhstan'}
  assert.deepEqual(cleanPlaces({results:[{...place,latitude:95},{...place,extra:1},null]}),
    [{...place,name:'Almaty'}])
})
test('GitHub only restores typed cached rows and known navigation paths',()=>{
  const valid={key:'a/b#activity',time:stamp,stars:7,rows:[{kind:'#1',title:'UI',path:'/issues/1'}]}
  assert.deepEqual(cleanGithubCache(valid,valid.key,stamp),valid)
  assert.equal(cleanGithubCache({...valid,rows:[{...valid.rows[0],path:'/unexpected'}]},valid.key,stamp),null)
  assert.equal(cleanGithubCache({...valid,rows:null},valid.key,stamp),null)
  assert.equal(cleanGithubCache({...valid,time:stamp+86400000},valid.key,stamp),null)
})
