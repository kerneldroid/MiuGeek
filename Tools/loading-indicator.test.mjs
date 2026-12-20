import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('../MiuGeek/', import.meta.url))
const bundle = await build({ absWorkingDir: dir, entryPoints: ['mini-material3/loading-indicator.js'], bundle: true, write: false, format:'esm' })
const lib = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
test('all seven Compose morph stages generate closed, finite cubic outlines', () => {
  const outlines = new Set(Array.from({length:7}, (_,i) => lib.loadingFrameAt(650 * i).d))
  assert.equal(outlines.size, 7)
  for (let ms = 0; ms < 4550; ms += 16) {
    const frame = lib.loadingFrameAt(ms)
    assert.match(frame.d, /^M-?\d+ -?\d+C[-0-9 ]+Z$/)
    assert(Number.isFinite(frame.centerX)); assert(Number.isFinite(frame.centerY))
  }
  assert.equal(lib.loadingFrameAt(4550).d, lib.loadingFrameAt(0).d)
})
test('reduced motion keeps a static SoftBurst; time changes a regular frame', () => {
  assert.deepEqual(lib.loadingFrameAt(1900,true), lib.loadingFrameAt(0))
  assert.notEqual(lib.loadingFrameAt(80).d, lib.loadingFrameAt(0).d)
  const t = 650 * 7 * 4 // 28 transitions: morph angle returns to its initial orientation.
  const observed = (lib.loadingFrameAt(t).rotation - lib.loadingFrameAt(0).rotation + 360) % 360
  assert.ok(Math.abs(observed - (t % 4666) / 4666 * 360) < 1e-9)
})
