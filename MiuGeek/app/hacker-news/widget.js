import { icon, lang, read, root, save, state, t, write } from '../core/preferences.js'
import { connectedGroup, createLoadingIndicator, syncConnected } from '../../mini-material3/index.js'
import { $, esc } from '../../mini-material3/dom.js'
import { cleanCached, discussionURL, feedURL, loadStories, shouldKeepStories, ttlMs, validFeed } from './api.js'

// Official Hacker News mark, bundled locally: https://news.ycombinator.com/y18.svg
const hnMark = 'data:image/svg+xml,' + encodeURIComponent('<svg height="18" viewBox="4 4 188 188" width="18" xmlns="http://www.w3.org/2000/svg"><path d="m4 4h188v188h-188z" fill="#f60"/><path d="m73.2521756 45.01 22.7478244 47.39130083 22.7478244-47.39130083h19.56569631l-34.32352071 64.48661468v41.49338532h-15.98v-41.49338532l-34.32352071-64.48661468z" fill="#fff"/></svg>')

const modes = ['top','new']
const retryDelay = 75000
const minManualDelay = 4000
const attempts = { top:0, new:0 }, wake = { top:0, new:0 }, errors = { top:false, new:false }
let view, job, snapshot
const feedLabel = Object.freeze({ top:'hnTop', new:'hnNew' })

function records() {
  if (!snapshot) {
    const saved = read('hackerNewsFeed', {})
    snapshot = Object.fromEntries(modes.map(key=>[key,cleanCached(saved?.[key])]))
  }
  return snapshot
}
function actionLink(text, href, className) {
  const node = document.createElement('a')
  node.className = className
  node.href = href
  node.rel = 'noopener noreferrer'
  node.referrerPolicy = 'no-referrer'
  if (state.newTab) node.target = '_blank'
  if (text) node.textContent = text
  return node
}
function row(story) {
  const li = document.createElement('li')
  const body = document.createElement('div')
  body.className = 'hn-story-body'
  const title = actionLink(story.title,story.url || discussionURL(story.id),'hn-story-title')
  title.title = story.title
  body.append(title)
  const meta = document.createElement('small')
  meta.className = 'hn-story-meta'
  const numeric = new Intl.NumberFormat(lang,{notation:'compact'})
  const website = story.url ? new URL(story.url).hostname.replace(/^www\./,'') : 'news.ycombinator.com'
  meta.textContent = [website, story.score !== null ? numeric.format(story.score) + ' ' + t('hnPoints') : ''].filter(Boolean).join(' · ')
  body.append(meta)
  li.append(body)
  if (story.url) {
    const comments = actionLink('',discussionURL(story.id),'hn-discussion')
    const text = document.createElement('span')
    text.textContent = story.comments === null ? '' : numeric.format(story.comments)
    comments.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-5 3v-3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="M8 10h8"/></svg>'
    comments.append(text)
    comments.setAttribute('aria-label',t('hnDiscussion') + (story.comments === null ? '' : ' · ' + numeric.format(story.comments)))
    comments.title = t('hnDiscussion')
    li.append(comments)
  }
  return li
}
function setupWidget() {
  const host = $('#hackerNews')
  const choices = connectedGroup({label:t('hnFeed'),value:state.hnMode,choices:modes.map(value=>({value,label:t(feedLabel[value])}))})
  host.innerHTML = `<div class="toolHead hn-head">
 <a class="tit hn-site" href="${feedURL(state.hnMode)}"><img class="hn-mark" width="30" height="30" alt="" src="${hnMark}"><span>Hacker News</span></a>
 <button type="button" class="chipIcon hn-refresh" data-hn-refresh aria-label="${esc(t('refresh'))}"><span class="hn-refresh-icon">${icon('refresh')}</span></button></div>
 <div class="hn-feeds">${choices}</div>
 <ol class="hn-stories" aria-label="${esc(t('hnStories'))}"></ol><p class="hn-status" role="status"></p>`
  const refresh = $('[data-hn-refresh]',host)
  const loader = createLoadingIndicator({decorative:true,document:host.ownerDocument})
  refresh.append(loader.element)
  refresh.onclick = () => syncHackerNews(true)
  const tabs = $('.hn-feeds .segments',host)
  for(const tab of tabs.children) tab.onclick=()=>{
    if (tab.dataset.value === state.hnMode || !validFeed(tab.dataset.value)) return
    save('hnMode',tab.dataset.value)
    syncHackerNews()
  }
  return { host,loader,refresh,tabs,status:$('.hn-status',host),list:$('.hn-stories',host),site:$('.hn-site',host) }
}
function paint(record, mode, busy) {
  const {loader,refresh,tabs,status,list,site} = view
  syncConnected(tabs.children,mode)
  site.href=feedURL(mode)
  site.rel='noopener noreferrer'
  site.referrerPolicy='no-referrer'
  if (state.newTab) site.target='_blank'
  else site.removeAttribute('target')
  if (view.record !== record || view.mode !== mode || view.lang !== lang || view.target !== state.newTab) {
    view.record=record; view.mode=mode; view.lang=lang; view.target=state.newTab
    list.replaceChildren(...(record?.stories || []).map(row))
  }
  for(const button of tabs.children) {
    const text = t(feedLabel[button.dataset.value])
    if (button.textContent !== text) button.textContent = text
  }
  tabs.setAttribute('aria-label',t('hnFeed'))
  list.setAttribute('aria-label',t('hnStories'))
  list.setAttribute('aria-busy',String(busy))
  refresh.setAttribute('aria-label',t('refresh'))
  refresh.setAttribute('aria-disabled',String(busy || root.dataset.edit === 'true'))
  refresh.title=t('refresh')
  loader.setActive(busy)
  let message=''
  if (busy) message=t('hnLoading')
  else if (errors[mode]) message=t(record?.stories.length ? 'hnStale':'hnError')
  else if (!record && root.dataset.edit==='true') message=t('hnAfterEdit')
  else if (record && !record.stories.length) message=t('hnEmpty')
  else if (record?.partial) message=t('hnPartial')
  else if (record && Date.now()-record.time>=ttlMs) message=t('hnStale')
  if (status.textContent !== message) status.textContent=message
}
function syncHackerNews(manual = false) {
  const mode = state.hnMode
  const enabled = state.hackerNews === true
  const visible = enabled && root.dataset.edit !== 'true' && !document.hidden
  if (job && (!visible || mode !== job.mode)) {
    job.controller.abort()
    wake[job.mode] = 0
    job = null
  }
  if (!enabled) {
    view?.loader.setActive(false)
    return
  }
  view ??= setupWidget()
  const record = cleanCached(records()[mode])
  // Keep the stored object identity when validation succeeds, so refresh doesn't replace focused articles.
  const stableRecord = record ? records()[mode] : null
  const now = Date.now()
  const begin = visible && !job && (manual ? now-attempts[mode] >= minManualDelay :
    now >= wake[mode] && (!stableRecord || stableRecord.partial || now-stableRecord.time >= ttlMs))
  if (begin) {
    const run = {mode,controller:new AbortController()}
    job = run
    attempts[mode]=now
    wake[mode]=now+retryDelay
    void loadStories(mode,{signal:run.controller.signal}).then(result=>{
      if (job !== run || !state.hackerNews) return
      if (shouldKeepStories(records()[mode],result)) {
        errors[mode]=true
        return
      }
      records()[mode]=result
      write('hackerNewsFeed',records())
      errors[mode]=false
    },()=>{
      if (job === run && state.hackerNews) errors[mode]=true
    }).finally(()=>{
      if (job !== run) return
      job=null
      syncHackerNews()
    })
  }
  paint(stableRecord,mode,Boolean(job))
}
function initHackerNews() {
  document.addEventListener('visibilitychange',()=>syncHackerNews())
  window.addEventListener('online',()=>syncHackerNews())
  setInterval(()=>syncHackerNews(),60000)
}

export { initHackerNews, syncHackerNews }
