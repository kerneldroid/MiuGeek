import { t } from "../core/preferences.js"
import { address } from "../search/omnibox.js"
import { esc } from "../../mini-material3/dom.js"

// Markdown is tokenized before escaping. No raw HTML, embedded media or remote content.
function inlineMD(line) {
  const parts = /`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*|\[([^\]\[]+)\]\((https?:\/\/[^\s)]+)\)/gi
  let out = '',
    pos = 0
  for (const m of line.matchAll(parts)) {
    out += esc(line.slice(pos, m.index))
    pos = m.index + m[0].length
    if (m[6]) {
      const url = address(m[6])
      out += url
        ? `<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(m[5])}</a>`
        : esc(m[0])
    } else {
      const tag = ['', 'code', 'strong', 'del', 'em'][m.findIndex((v, i) => i > 0 && v !== undefined)]
      out += '<' + tag + '>' + esc(m.slice(1).find(Boolean)) + '</' + tag + '>'
    }
  }
  return out + esc(line.slice(pos))
}
function markdown(src) {
  let html = '',
    total = 0,
    done = 0,
    block = false
  src.split('\n').forEach((s, n) => {
    if (/^\s*```/.test(s)) {
      html += block ? '</code></pre>' : '<pre><code>'
      block = !block
      return
    }
    if (block) {
      html += esc(s) + '\n'
      return
    }
    const task = s.match(/^\s*[-*] \[([ xX])\] (.*)$/)
    const head = s.match(/^(#{1,3})\s+(.+)$/)
    if (task) {
      const checked = task[1] !== ' '
      total++
      if (checked) done++
      html += `<label class="task"><input type="checkbox" data-line="${n}" aria-label="${esc(task[2] || t('mdTask'))}" ${checked ? 'checked' : ''}><span>${inlineMD(task[2])}</span></label>`
    } else if (head) html += '<div class="mdH h' + head[1].length + '">' + inlineMD(head[2]) + '</div>'
    else if (/^> /.test(s)) html += '<blockquote>' + inlineMD(s.slice(2)) + '</blockquote>'
    else if (/^[-*] /.test(s)) html += '<div class="mdBullet">' + inlineMD(s.slice(2)) + '</div>'
    else html += '<div>' + (inlineMD(s) || '<br>') + '</div>'
  })
  return { html: html + (block ? '</code></pre>' : ''), total, done }
}

export { markdown }
