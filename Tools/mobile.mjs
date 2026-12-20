// Offline after npm ci. The installed extension never loads or needs esbuild.
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
const root = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'))
const output = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '..', `MiuGeek-${manifest.version}-Mobile.html`)
const common = { absWorkingDir: root, bundle: true, write: false, charset: 'utf8', legalComments: 'inline', logLevel: 'warning' }
const [app, css, icon, template] = await Promise.all([
  build({ ...common, entryPoints: ['app/main.js'], format: 'iife', platform: 'browser', target: 'chrome120' }),
  build({ ...common, entryPoints: ['style.css'], loader: { '.woff2': 'dataurl', '.png': 'dataurl' } }),
  readFile(resolve(root, 'assets/duck.png')),
  readFile(resolve(root, 'newtab.html'), 'utf8'),
])
const js = app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const script = '\n' + js
const scriptHash = createHash('sha256').update(script).digest('base64')
const connectSrc = manifest.content_security_policy.extension_pages.split(';').map(part => part.trim()).find(part => part.startsWith('connect-src '))
if (!connectSrc) throw Error('No extension network policy')
// The script hash covers exactly the embedded script text. Inline styles are needed for
// theme/motion tokens; HTTPS images keep user-configured shortcut favicons working.
const policy = [
  "default-src 'none'", "script-src 'sha256-" + scriptHash + "'", "style-src 'unsafe-inline'",
  "img-src data: blob: https:", "font-src data:", "media-src blob:", connectSrc, "object-src 'none'",
  "base-uri 'none'", "frame-src 'none'", "form-action 'none'",
].join('; ')
const notices = await Promise.all([
  'NOTICE.md', 'assets/Apache-2.0.txt', 'assets/googlesans-OFL.txt',
  'assets/googlesansflex-OFL.txt', 'assets/googlesanscode-OFL.txt',
].map(file => readFile(resolve(root, file), 'utf8')))
const license = '<!-- Embedded source and font notices\n' + notices.join('\n\n').replace(/-->/g, '-- >') + '\n-->\n'
const result = template
  .replace('<head>', () => '<head>\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">\n<meta name="referrer" content="no-referrer">\n' + license)
  .replace('src="assets/duck.png"', () => `src="data:image/png;base64,${icon.toString('base64')}"`)
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css.outputFiles[0].text + '</style>')
  .replace('<script type="module" src="app/main.js"></script>', () => '<script>' + script + '</script>')
if (/<script[^>]*\bsrc=|<link[^>]*rel="stylesheet"|\b(?:href|src)="assets\//i.test(result)) throw Error('The standalone still needs an external runtime file')
await writeFile(output, result)
console.log(output)
