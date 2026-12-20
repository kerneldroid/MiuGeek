import assert from 'node:assert/strict'
import test from 'node:test'
import { SESSION_MS, fetchGithub, fineGrainedToken, githubTokenSession, repoName } from '../MiuGeek/app/github/api.js'

const repo = 'owner/fixture'
const fixture = 'github_pat_FAKE_TOOL_TEST_NOT_A_CREDENTIAL'
const host = 'https://api.github.com/repos/' + repo
const meta = {full_name: repo, visibility: 'public', private: false, stargazers_count: 17}
const json = (body, init = {}) =>
  new Response(JSON.stringify(body), { ...init, headers: {'content-type':'application/json', ...init.headers} })
function replaceFetch(t, handles) {
  const previous = globalThis.fetch
  const calls = []
  globalThis.fetch = (url, options) => {
    calls.push({url, options})
    assert.ok(handles.length, 'Unexpected GitHub request')
    return Promise.resolve(handles.shift()(url, options))
  }
  t.after(() => { globalThis.fetch = previous })
  return calls
}

test('GitHub session accepts only fine-grained tokens and expires, clears and scopes them to the selected repository', () => {
  let time = 0
  const session = githubTokenSession(() => time)
  assert.equal(fineGrainedToken(fixture), fixture)
  for (const bad of ['', 'ghp_FAKE_CLASSIC_CREDENTIAL', fixture+'\nX-Fake:yes', fixture.slice(0,19), {}, 'Bearer '+fixture])
    assert.equal(fineGrainedToken(bad), '')
  assert.ok(session.set(repo, fixture))
  assert.equal(session.get('OWNER/FIXTURE'), fixture)
  assert.equal(session.get('owner/other'), undefined)
  assert.equal(JSON.stringify(session), '{}')
  time += SESSION_MS
  assert.equal(session.get(repo), undefined)
  assert.ok(session.set(repo, fixture))
  session.clear()
  assert.equal(session.get(repo), undefined)
  assert.equal(repoName('https://github.com/owner/fixture'), repo)
})

test('anonymous GitHub fetch retains only fixed public paths and never sends Authorization', async t => {
  const calls = replaceFetch(t, [() => json(meta), () => json([{title:'fixture', number:1}])])
  const data = await fetchGithub(repo, 'activity')
  assert.equal(data.stars, 17)
  assert.deepEqual(calls.map(p=>p.url), [host, host+'/issues?state=open&sort=updated&per_page=8'])
  assert.ok(calls.every(p=>p.options.credentials==='omit' && p.options.redirect==='error' && !p.options.headers))
})

test('authenticated GitHub requests use a bounded header on three fixed read-only, non-cached calls', async t => {
  const calls = replaceFetch(t, [() => json(meta), () => json({name:'Latest release'}), () => json(meta)])
  const data = await fetchGithub(repo, 'releases', {token:fixture})
  assert.equal(data.result.name, 'Latest release')
  assert.deepEqual(calls.map(p=>p.url), [host, host+'/releases/latest', host])
  for (const {url, options} of calls) {
    assert.ok(!url.includes(fixture))
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.headers.Authorization, 'Bearer '+fixture)
  }
})

test('authenticated feed rejects non-public and redirected metadata before requesting content', async t => {
  const calls = replaceFetch(t, [
    () => json({...meta, visibility:'internal'}),
    () => json({...meta, private:true}),
    () => json({...meta, full_name:'other/fixture'}),
    () => { const res = json(meta); Object.defineProperty(res, 'redirected', {value:true}); return res },
    () => { const res = json(meta); Object.defineProperty(res, 'url', {value:'https://example.com/'}); return res },
  ])
  for(let n=0;n<3;n++) await assert.rejects(fetchGithub(repo, 'activity', {token:fixture}), /^Error: ghTokenPublic$/)
  for(let n=0;n<2;n++) await assert.rejects(fetchGithub(repo, 'activity', {token:fixture}), /^Error: ghTokenUnavailable$/)
  assert.deepEqual(calls.map(p=>p.url), Array(5).fill(host))
})

test('authenticated feed will not return rows if visibility has changed and ignores drafts', async t => {
  replaceFetch(t, [
    () => json(meta), () => json([{number:12,title:'fixture'}]), () => json({...meta,private:true,visibility:'private'}),
    () => json(meta), () => json({tag_name:'v0.1',draft:true}), () => json(meta),
  ])
  await assert.rejects(fetchGithub(repo, 'activity', {token:fixture}), /^Error: ghTokenPublic$/)
  assert.equal((await fetchGithub(repo, 'releases',{token:fixture})).result,null)
})

test('unexpected URL schemes, arbitrary API paths, empty credentials and expired requests never fetch', async t => {
  const calls = replaceFetch(t, [])
  const controller = new AbortController()
  controller.abort(Error('stopped'))
  await assert.rejects(fetchGithub(repo, 'activity', {token:fixture, signal:controller.signal}), /stopped/)
  await assert.rejects(fetchGithub(repo, 'activity',{token:''}), /ghTokenRejected/)
  await assert.rejects(fetchGithub(repo, '/user',{token:fixture}), /ghMissing/)
  for(const path of ['http://github.com/owner/fixture','owner/..','owner/r?reveal=true','owner/r#note','owner/a%2Fb','owner@host/fixture','owner/fixture/secret'])
    await assert.rejects(fetchGithub(path, 'activity',{token:fixture}), /ghMissing/)
  assert.equal(calls.length,0)
})

test('authenticated HTTP limits and denial are classified without printing provider response', async t => {
  replaceFetch(t, [
    () => json({body:fixture},{status:403,headers:{'x-ratelimit-remaining':'0'}}),
    () => json({body:fixture},{status:401}),
    () => json({body:fixture},{status:403}),
    () => json({body:fixture},{status:502}),
  ])
  for(const key of ['ghTokenLimit','ghTokenRejected','ghTokenRejected','ghTokenUnavailable'])
    await assert.rejects(fetchGithub(repo, 'activity',{token:fixture}), e=>e.message===key)
})
