import { readPublicJSON } from '../core/public-json.js'

const origin = 'https://api.github.com'
const paths = Object.freeze({
  activity: '/issues?state=open&sort=updated&per_page=8',
  releases: '/releases/latest',
})
const SESSION_MS = 60 * 60 * 1000
const error = key => Error(key)

function repoName(value) {
  const name = String(value ?? '').trim()
    .replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '')
  return /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(name) ? name : ''
}

// Only GitHub fine-grained personal access tokens. Reject control characters,
// classic PATs and arbitrary credential types before making a request.
function fineGrainedToken(value) {
  const candidate = typeof value === 'string' ? value.trim() : ''
  return /^github_pat_[A-Za-z0-9_]{20,240}$/.test(candidate) ? candidate : ''
}

function githubTokenSession(now = Date.now) {
  let credential, expiry = 0
  function clear() { credential = undefined; expiry = 0 }
  return {
    set(repo, value) {
      const token = fineGrainedToken(value)
      const name = repoName(repo)
      if (!token || !name) return false
      credential = {repo: name.toLowerCase(), token}
      expiry = now() + SESSION_MS
      return true
    },
    get(repo) {
      if (expiry && expiry <= now()) clear()
      return credential?.repo === repoName(repo).toLowerCase() ? credential?.token : undefined
    },
    clear,
  }
}

async function fetchGithub(repo, feed, { token, signal: callerSignal } = {}) {
  // No caller-controlled URL or path is ever accepted, including redirects.
  if (!repoName(repo) || repoName(repo) !== repo || !Object.hasOwn(paths, feed)) throw error('ghMissing')
  const auth = token !== undefined
  if (auth && (!fineGrainedToken(token) || fineGrainedToken(token) !== token)) throw error('ghTokenRejected')
  const timeout = AbortSignal.timeout(auth ? 12000 : 9000)
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout
  async function api(path) {
    if (signal.aborted) throw signal.reason
    const url = origin + '/repos/' + repo + path
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal,
      ...(auth && {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + token,
          'X-GitHub-Api-Version': '2026-03-10',
        },
      }),
    })
    if (!res.ok || res.redirected || (res.url && res.url !== url)) {
      if (res.body && !res.body.locked) void res.body.cancel().catch(() => {})
      if (res.redirected || (res.url && res.url !== url)) throw error(auth ? 'ghTokenUnavailable' : 'ghOffline')
      if (res.status === 404 && path === paths.releases) return null
      if (auth) {
        if (res.status === 429 || res.status === 403 &&
            (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')))
          throw error('ghTokenLimit')
        if ([401, 403, 404].includes(res.status)) throw error('ghTokenRejected')
        throw error('ghTokenUnavailable')
      }
      throw error([429, 403].includes(res.status) ? 'ghLimit' : res.status === 404 ? 'ghMissing' : 'ghOffline')
    }
    return readPublicJSON(res, {maxBytes: 1024 * 1024, signal})
  }
  function assertPublic(meta) {
    if (meta?.private !== false || meta?.visibility !== 'public' ||
        typeof meta.full_name !== 'string' || meta.full_name.toLowerCase() !== repo.toLowerCase())
      throw error('ghTokenPublic')
  }
  const meta = await api('')
  if (auth) assertPublic(meta)
  const result = await api(paths[feed])
  // Recheck visibility before returning rows; a repository can change while
  // the feed is loading. Authenticated responses remain memory-only regardless.
  if (auth) assertPublic(await api(''))
  return {
    stars: meta?.stargazers_count,
    result: auth && feed === 'releases' && result?.draft ? null : result,
  }
}

export { SESSION_MS, fetchGithub, fineGrainedToken, githubTokenSession, repoName }
