import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const root = new URL('../MiuGeek/', import.meta.url)
const load = path => readFile(new URL(path, root), 'utf8')
const moduleAt = async path => {
  const result = await build({ absWorkingDir:fileURLToPath(root), entryPoints:[path], bundle:true, format:'esm', write:false })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
}
const { weatherIcon, weatherKind, weatherLabel } = await moduleAt('app/weather/icons.js')

test('all supported WMO conditions have the right semantic icon group and label', () => {
  const examples = {
    sky:[0], part:[1,2], overcast:[3], fog:[45,48], drizzle:[51,53,55], ice:[56,57,66,67],
    rain:[61,63,65,80,81,82], snow:[71,73,75,77,85,86], storm:[95,96,99],
  }
  for (const [kind, codes] of Object.entries(examples)) for (const code of codes) {
    assert.equal(weatherKind(code),kind)
    assert.equal(weatherLabel(code),kind)
    assert.match(weatherIcon(code),new RegExp(`data-weather-kind="${kind}"`))
  }
  assert.equal(weatherKind(undefined),'unknown')
  assert.equal(weatherLabel(73),'snow')
  assert.equal(weatherLabel(1000),'weatherUnknown')
})
test('original icon family shares a safe viewbox and rounded stroke, with distinct sky and precipitation silhouettes', () => {
  const icons = [weatherIcon(0), weatherIcon(0,false), weatherIcon(2), weatherIcon(2,false),
    ...[3,45,53,57,61,73,95,undefined].map(code=>weatherIcon(code))]
  assert.equal(new Set(icons.map(icon=>icon.slice(icon.indexOf('>')))).size,icons.length)
  for (const svg of icons) {
    assert.match(svg,/viewBox="0 0 32 32" fill="none" stroke="currentColor"/)
    assert.match(svg,/stroke-linecap="round" stroke-linejoin="round"/)
    assert.match(svg,/aria-hidden="true" focusable="false"/)
    assert.doesNotMatch(svg,/\b(?:href|src|id|style)=|<(?:script|image|foreignObject)\b/i)
  }
})
test('Appearance does not override the shared scrim, and Glass keeps blur without a permanent decorative outline', async () => {
  const source = await load('styles/appearance.css')
  assert.doesNotMatch(source,/#settings[^{}]*::backdrop/)
  const css = await load('styles/responsive.css')
  const start = css.indexOf('blur(22px) saturate(145%)')
  assert(start !== -1)
  const block = css.slice(css.lastIndexOf('{',start),css.indexOf('}',start))
  assert.match(block,/color-mix\(in srgb/)
  assert.doesNotMatch(block,/\b(?:outline|outline-offset)\s*:/)
  assert.match(await load('styles/base.css'),/:focus-visible\s*\{[^}]*outline:/)
})
test('weather disc and weather stroke remain readable across the existing page themes', async () => {
  const {palette} = await moduleAt('app/theme/palette.js')
  const rgb=x=>[x.slice(1,3),x.slice(3,5),x.slice(5,7)].map(t=>parseInt(t,16)/255)
  const mix=(first,second,r)=>first.map((v,i)=>v*r+second[i]*(1-r))
  const lum=v=>v.reduce((n,c,i)=>n+[.2126,.7152,.0722][i]*(c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4),0)
  const contrast=(a,b)=>{const x=lum(a), y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
  let worst=Infinity
  for (const seed of ['#006c62','#b7424c','#7651ba','#4464c5','#b3531f','#798528','#aa3882','#28738c']) {
    for (const mode of ['calm','expressive','vivid']) for (const dark of [false,true]) {
      const colors=palette(seed,mode,dark)
      const panel=mix(rgb(colors.sun),rgb(colors.sand),.30)
      const ink=rgb(colors.sandText), accent=mix(ink,rgb(colors.p),.22)
      worst=Math.min(worst,contrast(panel,ink),contrast(panel,accent))
    }
  }
  assert(worst>=3,`Worst sampled contrast ${worst}`)
  console.log(`Weather glyph contrast among 48 palette settings: at least ${worst.toFixed(2)}:1`)
})
