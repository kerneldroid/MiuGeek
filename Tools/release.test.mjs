import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,rm} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
const read = path => readFile(new URL(path,import.meta.url),'utf-8')
test('release version agrees across build metadata and docs link to the latest release', async()=>{
  const [manifest,pkg,lock,readme,notice] = await Promise.all(
    ['../MiuGeek/manifest.json','./package.json','./package-lock.json','../README.md','../MiuGeek/NOTICE.md'].map(read))
  const version=JSON.parse(manifest).version
  assert.match(version,/^\d+\.\d+\.\d+$/)
  assert.equal(JSON.parse(pkg).version,version)
  assert.equal(JSON.parse(lock).version,version)
  assert.equal(JSON.parse(lock).packages[''].version,version)
  assert.equal(readme.split('\n')[0], '# MiuGeek')
  assert.match(readme, /\[latest release\]\(\.\.\/\.\.\/releases\/latest\)/)
  assert(!/MiuGeek-\d+\.\d+\.\d+-(?:Extension\.zip|Mobile\.html)/.test(readme))
  assert(notice.startsWith('# MiuGeek implementation notes\n'))
})
test('standalone embeds the isolated HN SVG and hashes only the external-file-free app script',async()=>{
  const tmp=await mkdtemp(join(tmpdir(),'miu-release-test-'))
  try {
    const filename=join(tmp,'test.html')
    await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./mobile.mjs',import.meta.url)),filename])
    const html=await readFile(filename,'utf-8')
    const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    assert.equal(scripts.length,1)
    assert(!/<script[^>]*\bsrc=/.test(html))
    const h=createHash('sha256').update(scripts[0][1]).digest('base64')
    const csp=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1]
    assert(csp?.includes("script-src 'sha256-"+h+"'"))
    assert(csp?.includes("object-src 'none'"))
    assert.match(html, /y18\.svg/)
    assert.match(html, /viewBox="4 4 188 188"/)
    assert.match(html, /m73\.2521756 45\.01/)
    assert.match(html, /<img class="hn-mark"/)
    assert(!html.includes('<svg class="hn-mark"'))
    assert(!html.includes('src="https://news.ycombinator.com/y18.svg"'))
  } finally {await rm(tmp,{recursive:true,force:true})}
})

test('extension only overrides the new tab and ships every declared raster icon', async()=>{
  const manifest=JSON.parse(await read('../MiuGeek/manifest.json'))
  assert.deepEqual(manifest.chrome_url_overrides,{newtab:'newtab.html'})
  for (const key of ['background','action','options_ui','options_page','content_scripts','chrome_settings_overrides','externally_connectable']) {
    assert.equal(Object.hasOwn(manifest,key),false,key)
  }
  assert(!manifest.permissions?.includes('geolocation'))
  assert(!manifest.optional_permissions?.includes('geolocation'))
  assert.match(manifest.content_security_policy.extension_pages, /form-action 'none'/)
  const forecast=await read('../MiuGeek/app/weather/forecast.js')
  assert(!forecast.includes('chrome.permissions'))
  assert.match(forecast,/navigator\.geolocation\.getCurrentPosition/)
  for (const [size,icon] of Object.entries(manifest.icons)) {
    const png=await readFile(new URL('../MiuGeek/'+icon,import.meta.url))
    assert.equal(png.readUInt32BE(16),Number(size))
    assert.equal(png.readUInt32BE(20),Number(size))
  }
  const logo=await read('../MiuGeek/assets/brand.svg')
  assert(!/<(?:text|image)\b/.test(logo))
})
