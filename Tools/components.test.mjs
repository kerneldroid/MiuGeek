import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
const load = p => readFile(new URL('../MiuGeek/' + p, import.meta.url), 'utf8')
const packed = await build({ absWorkingDir: root, entryPoints: ['mini-material3/index.js'], bundle: true, write: false, format: 'esm' })
const ui = await import('data:text/javascript;base64,' + Buffer.from(packed.outputFiles[0].contents).toString('base64'))
test('horizontal choices share one active state and escape labels', () => {
  const html=ui.connectedGroup({ label: 'A & B', value: 'x', choices: [{ value:'x', label:'<ok>',id:'yes' },{value:'y',label:'Y',data:{feed:'next'}}] })
  assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1)
  assert.match(html,/aria-label="A &amp; B"/); assert.match(html,/&lt;ok&gt;/); assert.match(html,/id="yes"/); assert.match(html,/data-feed="next"/)
})
test('vertical choices support a single group in both presentation modes', () => {
  for(const heading of [false,true]) {
    const html=ui.connectedList({ label:'Choose', heading, options:[{value:'g',label:'G'},{value:'d',label:'D'}],value:'d',optionKey:'provider' })
    assert.equal((html.match(/<button /g)||[]).length,2); assert.match(html,/role="group"/);assert.match(html,/data-provider="d" aria-pressed="true"/)
    assert.equal(html.includes('<div>Choose</div>'),heading)
  }
})
test('language picker uses a native invoker and one selected option', () => {
  const html=ui.selectMenu({ label:'Language', triggerId:'lang', id:'languages', value:'ru', action:'languageChoice', options:[{value:'en',label:'English'},{value:'ru',label:'Русский'}] })
  assert.match(html,/popovertarget="languages"/);assert.match(html,/popover="auto"/)
  assert.equal((html.match(/aria-selected="true"/g)||[]).length,1);assert.match(html,/data-value="ru" aria-selected="true"/)
})
test('switch exposes the real checked state and readable hint',()=>{
  const html=ui.switchRow({key:'motion',label:'Motion',checked:false,indicator:'-',hint:'Pause <all>'})
  assert.match(html,/aria-checked="false"/);assert.match(html,/Pause &lt;all&gt;/)
})
test('range input normalizes nonzero bounds and links to output',()=>{
  const html=ui.slider({ id:'volume',outputId:'out',label:'Volume',min:10,max:20,value:15,suffix:' dB' })
  assert.match(html,/--level:50%/);assert.match(html,/for="volume"/);assert.match(html,/15 dB/)
})
test('the MV3 new-tab entry bundles with local imports and no external runtime',async()=>{
  const m=JSON.parse(await load('manifest.json'))
  const page=await load(m.chrome_url_overrides.newtab)
  const entry=page.match(/<script type="module" src="([^"]+)"><\/script>/)?.[1]
  assert.equal(entry,'app/main.js')
  {
    const run=await build({absWorkingDir:root,entryPoints:[entry],bundle:true,write:false,format:'esm',metafile:true})
    assert.ok(Object.keys(run.metafile.inputs).length>=2)
    assert.ok(Object.values(run.metafile.inputs).every(x=>x.imports.every(i=>!i.external)))
  }
})
