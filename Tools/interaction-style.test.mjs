import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const source = new URL('../MiuGeek/', import.meta.url)
const options = { absWorkingDir: fileURLToPath(source), bundle:true, write:false, format:'esm' }
const load = path => readFile(new URL(path,source),'utf8')
const [picker, github, indicator, html] = await Promise.all([
  load('mini-material3/file-picker.css'), load('styles/workspace.css'),
  load('mini-material3/loading-indicator.js'), load('mini-material3/file-picker.js'),
])
const rule = (css, selector) => {
  const start = css.indexOf(selector)
  assert(start >= 0, selector)
  return css.slice(start, css.indexOf('}', start))
}
const block = rule(picker, '.m3-file-button {')
const pressed = rule(picker, '.m3-file-button:active,')
const property = (rule, name, pattern = '([^;]+)') => rule.match(new RegExp('(?:^|[\\s;])' + name + '\\s*:\\s*' + pattern + ';'))?.[1]
test('file picker morphs between two actual radii without a used-radius plateau', () => {
  const height = Number(property(block, 'min-block-size', '([0-9]+)px'))
  const start = Number(property(block, 'border-radius', '([0-9]+)px'))
  const end = Number(property(pressed, 'border-radius', '([0-9]+)px'))
  assert(height >= 44)
  assert(start <= height / 2)
  assert(end >= 12 && end < start)
  assert.match(property(block, 'transition'), /border-radius\s+\d+ms\s+cubic-bezier/)
  const sizes = [0,.25,.5,.75,1].map(progress => Math.min(height / 2, start + (end - start) * progress))
  assert.equal(new Set(sizes).size,sizes.length,'all intermediate radii remain visible')
})
test('file picker keeps the native labelled input, keyboard focus and reduced-motion controls', () => {
  assert.match(html, /input type="file"/)
  assert.match(html, /label class="m3-file-button" for=/)
  assert.match(pressed, /\.m3-file-input:active\s*\+\s*\.m3-file-button/)
  assert.match(rule(picker, '.m3-file-input:focus-visible + .m3-file-button'), /outline:\s*3px/)
  assert.match(picker, /prefers-reduced-motion: reduce[\s\S]*?transition:\s*none/)
  assert.match(rule(picker, ":root[data-motion='false'] .m3-file-button"), /transition:\s*none/)
})
const usage = rule(github, '.ghRefresh .m3-loading-indicator')
const inversion = rule(github, '.ghRefresh:is(:hover, :active, [aria-disabled="true"])')
test('GitHub SVG inherits inverse busy/pressed foreground; the surface and foreground switch together', () => {
  assert.equal(property(usage, 'color'),'inherit')
  assert.match(indicator,/path\.setAttribute\('fill', 'currentColor'\)/)
  assert.equal(property(inversion,'background-color'),'var(--p)')
  assert.equal(property(inversion,'color'),'var(--onp)')
  assert.doesNotMatch(property(rule(github,'.ghRefresh {'),'transition'),/background|^color/)
  assert.match(github,/forced-colors: active[\s\S]+HighlightText/)
})
const bundle = await build({...options, entryPoints:['app/theme/palette.js']})
const {palette} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const seeds=['#006c62','#b7424c','#7651ba','#4464c5','#b3531f','#798528','#aa3882','#28738c','#b28d33']
const rgb=x=>[x.slice(1,3),x.slice(3,5),x.slice(5,7)].map(p=>parseInt(p,16)/255)
const lum=v=>v.reduce((n,c,i)=>n+[.2126,.7152,.0722][i]*(c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4),0)
const contrast=(a,b)=>{const x=lum(a), y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
test('actual palette tokens retain icon contrast in idle and latched/inverted day and night', () => {
  let idle=Infinity, inverted=Infinity
  for (const seed of seeds) for (const harmony of ['calm','expressive','vivid']) for (const dark of [false,true]) {
    const base=palette(seed,harmony,dark)
    const foreground=rgb(base.text)
    const surface=rgb(base.high).map((c,i)=>.92*c+.08*foreground[i])
    idle=Math.min(idle,contrast(surface,foreground))
    inverted=Math.min(inverted,contrast(rgb(base.p),rgb(base.onp)))
  }
  assert(idle >= 3); assert(inverted >= 3)
  console.log(`Minimum across 54 palettes: idle ${idle.toFixed(2)}:1; pressed/busy ${inverted.toFixed(2)}:1`)
})

test('the dock uses one visual feedback diameter without shrinking its buttons',async()=>{
  const appearance=await readFile(new URL('../MiuGeek/styles/appearance.css',import.meta.url),'utf8')
  const home=await readFile(new URL('../MiuGeek/styles/home.css',import.meta.url),'utf8')
  assert.match(appearance, /--dock-feedback-size: 38px/)
  assert.match(appearance, /--dock-feedback-size: 36px/)
  assert.match(appearance, /#controls > button::before[^}]+width: var\(--dock-feedback-size\)[^}]+height: var\(--dock-feedback-size\)/)
  assert.match(appearance, /#controls > button:active\s*\{\s*transform: none/)
  assert.match(appearance, /#controls button \{\s*min-width: 44px;\s*min-height: 44px/)
  assert(!home.includes('#controls button:hover'))
})
