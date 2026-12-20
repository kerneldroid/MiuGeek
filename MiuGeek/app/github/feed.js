import { SESSION_MS, fetchGithub, fineGrainedToken, githubTokenSession, repoName } from './api.js'
import { cleanGithubCache } from './data.js'
import { connectedGroup, createLoadingIndicator, syncConnected } from '../../mini-material3/index.js'
import { icon, lang, read, root, save, state, t, write } from "../core/preferences.js"
import { arrange } from "../home.js"
import { logo, target } from "../links/shortcuts.js"
import { modal, panel } from "../settings/preferences-panel.js"
import { sections } from "../settings/sections.js"
import { heading, show } from "../ui/dialogs.js"
import { $, esc } from "../../mini-material3/dom.js"

let repoAge
let repoRun = null,
  repoRetry = 0,
  repoWarning = ''
let repoView
const tokenSession = githubTokenSession()
let tokenTimer, tokenCache, tokenRepo = ''
const authWarnings = new Set(['ghTokenPublic', 'ghTokenRejected', 'ghTokenUnavailable', 'ghTokenLimit'])
function cancelRepoRun() {
  repoRun?.controller.abort()
  repoRun = null
}
function forgetToken({ keepRun = false } = {}) {
  if (!keepRun) cancelRepoRun()
  tokenSession.clear()
  clearTimeout(tokenTimer)
  if (tokenCache && repoView?.results) {
    repoView.results.replaceChildren()
    repoView.resultsMarkup = ''
  }
  tokenCache = null
  tokenRepo = ''
  repoRetry = 0
  repoWarning = ''
  const field = $('#githubToken')
  if (field) field.value = ''
  syncTokenStatus()
}
function syncTokenStatus() {
  const clear = $('#repoForm [data-clear-token]')
  if (clear) clear.hidden = !tokenRepo
  const status = $('#repoForm .ghTokenStatus')
  if (status) {
    status.textContent = tokenRepo ? t('ghTokenActive') : ''
    status.hidden = !tokenRepo
  }
}
function storeToken(repo, value) {
  forgetToken()
  if (!tokenSession.set(repo, value)) return
  tokenRepo = repo.toLowerCase()
  tokenTimer = setTimeout(() => {
    forgetToken()
    githubCard()
  }, SESSION_MS)
}

function setupRepo() {
  show(
    heading('github') +
      `<form id="repoForm">
 <label>${t('repo')}<input required maxlength="180" spellcheck="false" autocapitalize="off" placeholder="microsoft/vscode" value="${esc(state.repo)}"></label>
 <small>${t('repoHelp')}</small>
 <label>${t('ghToken')}<input id="githubToken" type="password" autocomplete="off" maxlength="255"
    spellcheck="false" autocapitalize="off" aria-describedby="ghTokenHint"></label>
 <small id="ghTokenHint">${t('ghTokenHint')}</small>
 <small class="ghTokenStatus" role="status" hidden></small>
 <button class="pill" data-clear-token type="button" hidden>${t('ghTokenClear')}</button>
 <div>${t('feed')}</div>${connectedGroup({ label: t('feed'), value: state.feed, choices: ['activity', 'releases'].map(value => ({
    value, label: t(value), data: { feed: value }
  })) })}
 <button class="filled pill">${icon('check')}${t('save')}</button></form>`,
  )
  const form = $('#repoForm'),
    input = form.querySelector('input'),
    tokenInput = form.querySelector('#githubToken')
  input.oninput = () => input.setCustomValidity('')
  tokenInput.oninput = () => tokenInput.setCustomValidity('')
  // Do not leave an unsubmitted secret in the closed dialog's DOM.
  modal.addEventListener('close', () => { tokenInput.value = '' }, {once: true})
  form.querySelector('[data-clear-token]').onclick = () => {
    forgetToken()
    githubCard(true)
  }
  syncTokenStatus()
  let feed = state.feed
  for (const b of form.querySelectorAll('[data-feed]'))
    b.onclick = () => {
      feed = b.dataset.feed
      syncConnected(form.querySelectorAll('[data-feed]'), feed)
    }
  form.onsubmit = (e) => {
    e.preventDefault()
    const repo = repoName(input.value)
    if (!repo) {
      input.setCustomValidity(t('invalidRepo'))
      input.reportValidity()
      return
    }
    const submitted = tokenInput.value
    if (submitted.trim() && !fineGrainedToken(submitted)) {
      tokenInput.setCustomValidity(t('ghTokenFormat'))
      tokenInput.reportValidity()
      return
    }
    if (fineGrainedToken(submitted)) storeToken(repo, submitted)
    else if (tokenRepo && tokenRepo !== repo.toLowerCase()) forgetToken()
    tokenInput.value = ''
    state.feed = feed
    state.github = true
    save('repo', repo)
    repoRetry = 0
    repoWarning = ''
    modal.close()
    arrange()
    githubCard()
    if (panel.open) sections()
  }
}
function githubCard(force = false, status = '') {
  const card = $('#github'),
    repo = repoName(state.repo),
    feed = state.feed
  const key = repo + '#' + feed
  const token = tokenSession.get(repo)
  if (tokenRepo && !token) forgetToken()
  if (repoRun && (!state.github || document.hidden || root.dataset.edit === 'true' || key !== repoRun.key))
    cancelRepoRun()
  const data = cleanGithubCache(token ? tokenCache : read('github',null),key)
  const url = 'https://github.com/' + repo
  const link = (path, title, cls) =>
    `<a class="${cls}" href="${esc(url + path)}" rel="noopener noreferrer"${target()}>${title}</a>`
  const canLoad =
    state.github &&
    !document.hidden &&
    root.dataset.edit !== 'true' &&
    repo &&
    !repoRun &&
    !status &&
    (force || (Date.now() > repoRetry && (!data || Date.now() - data.time >= repoAge)))
  const busy = Boolean(repoRun || canLoad)
  status = status || repoWarning
  const shellKey = JSON.stringify([repo, feed, lang, state.newTab])
  if (repoView?.key !== shellKey) {
    repoView?.loader?.dispose()
    const headingText = repo ? link('', '<b>' + esc(repo) + '</b>', 'ghName') : 'GitHub'
    card.innerHTML = `<div class="toolHead"><div class="tit">${logo('GitHub')}${headingText}</div>
 ${repo ? `<button type="button" class="chipIcon ghRefresh" data-refresh aria-label="${esc(t('refresh'))}"><span class="ghRefreshGlyph">${icon('refresh')}</span></button>` : ''}
 <button type="button" class="chipIcon" data-config aria-label="${esc(t('repo'))}" title="${esc(t('repo'))}">${icon('tune')}</button></div>
 ${!repo ? `<button type="button" class="noteEmpty" data-config>${icon('add')}${t('repoAdd')}</button>` :
    '<div class="ghBody"><div class="ghResults"></div><small class="ghWarning" role="status"></small></div><span class="ghRefreshStatus" role="status"></span>'}`
    const refresh = card.querySelector('[data-refresh]')
    const loader = refresh ? createLoadingIndicator({ decorative: true, document: card.ownerDocument }) : null
    if (loader) {
      refresh.append(loader.element)
      refresh.onclick = () => {
        if (refresh.getAttribute('aria-disabled') !== 'true') githubCard(true)
      }
    }
    for (const el of card.querySelectorAll('[data-config]')) el.onclick = setupRepo
    repoView = {
      key: shellKey, refresh, loader, results: card.querySelector('.ghResults'), warning: card.querySelector('.ghWarning'),
      announcer: card.querySelector('.ghRefreshStatus'),
    }
  }
  if (repoView.refresh) {
    const body = data
      ? data.rows.map(r => link(r.path, `<span>${esc(r.kind)}</span><b>${esc(r.title)}</b>${icon('arrow_outward')}`, 'ghLine'))
        .join('') || `<p>${t(feed === 'activity' ? 'noActivity' : 'noRelease')}</p>`
      : ''
    const results = data ? `<div class="ghMeta">${link('/stargazers', icon('star') + new Intl.NumberFormat(lang, { notation: 'compact' }).format(data.stars), '')}${link('/issues', 'Issues', '')}${link('/pulls', 'PR', '')}${link('/releases', t('releases'), '')}</div>${body}` : ''
    if (repoView.resultsMarkup !== results) {
      repoView.resultsMarkup = results
      repoView.results.innerHTML = results
    }
    repoView.refresh.title = data ? t('updatedAt') + ' ' + new Date(data.time).toLocaleString(lang, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }) : t('refresh')
    const warning = status ? t(status) : ''
    if (repoView.warning.textContent !== warning) repoView.warning.textContent = warning
    setRepoBusy(busy)
  }
  if (canLoad) loadGithub(repo, feed, key, token)
}
function setRepoBusy(busy) {
  const view = repoView
  if (!view?.refresh || view.busy === busy) return
  view.busy = busy
  view.refresh.setAttribute('aria-disabled', String(busy))
  view.results.setAttribute('aria-busy', String(busy))
  view.announcer.textContent = busy ? t('loadingRepo') : ''
  view.loader.setActive(busy)
}

async function loadGithub(repo, feed, key, token) {
  const controller = new AbortController(), run = { controller, key }
  const options = { signal: controller.signal }
  repoRun = run
  let error = '', fallbackWarning = '', response, authenticated = Boolean(token)
  try {
    if (authenticated) {
      try {
        response = await fetchGithub(repo, feed, { ...options, token })
      } catch (e) {
        if (repoRun !== run || controller.signal.aborted) return
        fallbackWarning = authWarnings.has(e.message) ? e.message : 'ghTokenUnavailable'
        forgetToken({keepRun: true})
        authenticated = false
        // A confirmed private/internal repository is not supported. For a
        // rejected token or CORS/network error, try public mode once.
        if (fallbackWarning === 'ghTokenPublic') throw Error(fallbackWarning)
      }
    }
    if (!response) response = await fetchGithub(repo, feed, options)
    const {stars, result} = response
    const rows =
      feed === 'activity'
        ? result.slice(0, 2).map((item) => ({
            kind: (item.pull_request ? 'PR ' : '#') + Number(item.number),
            title: String(item.title).slice(0, 180),
            path: (item.pull_request ? '/pull/' : '/issues/') + Number(item.number),
          }))
        : result
          ? [
              {
                kind: String(result.tag_name).slice(0, 24),
                title:
                  result.name && result.name !== result.tag_name
                    ? String(result.name).slice(0, 120)
                    : new Date(result.published_at).toLocaleDateString(lang),
                path: '/releases/latest',
              },
            ]
          : []
    const safe = cleanGithubCache({key,rows,time:Date.now(),stars},key)
    if (!safe) throw Error('GitHub response shape')
    if (repoRun === run && !controller.signal.aborted) {
      if (authenticated) tokenCache = safe
      else write('github',safe)
      repoRetry = Date.now() + 60000
    }
  } catch (e) {
    error = ['ghMissing', 'ghLimit'].includes(e.message) ? e.message : 'ghOffline'
    if (repoRun === run) repoRetry = Date.now() + 300000
  }
  if (repoRun !== run) return
  repoRun = null
  repoWarning = fallbackWarning || error
  if (root.dataset.edit !== 'true') githubCard(false, repoWarning)
  else setRepoBusy(false)
}
function refreshRepoIfDue() {
  if (document.hidden && repoRun) {
    githubCard()
    return
  }
  const key = repoName(state.repo) + '#' + state.feed
  const token = tokenSession.get(state.repo)
  if (tokenRepo && !token) forgetToken()
  const cached = cleanGithubCache(token ? tokenCache : read('github',null),key)
  if (
    state.github &&
    state.repo &&
    !document.hidden &&
    root.dataset.edit !== 'true' &&
    !repoRun &&
    Date.now() > repoRetry &&
    (!cached || Date.now() - cached.time >= repoAge)
  )
    githubCard()
}

function initFeed() {
  repoAge = 30 * 60 * 1000
  document.addEventListener('visibilitychange', refreshRepoIfDue)
  window.addEventListener('pagehide', () => forgetToken())
  window.addEventListener('pageshow', event => { if (event.persisted) githubCard() })
  setInterval(refreshRepoIfDue, 60000)
}

export { githubCard, initFeed, setupRepo }
