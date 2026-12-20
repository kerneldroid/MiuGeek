import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../MiuGeek/app/layout/drag-menu.js', import.meta.url), 'utf8')
const { suppressDragMenu } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))
const doc = { defaultView: {} }
const widget = { isConnected: true, hidden: false }
const link = { isConnected: true, hidden: false }
const inside = tile => ({ closest: selector => {
  assert.match(selector, /#shortcuts .*#widgets/)
  return tile
} })
const body = { contains: tile => tile === link || tile === widget }
const unrelatedControl = { closest: () => null, contains: () => false }

test('editor cancels native menus only on editable shortcut and widget surfaces', () => {
  assert.equal(suppressDragMenu(true, inside(link), null, doc), true)
  assert.equal(suppressDragMenu(true, inside(widget), null, doc), true)
  assert.equal(suppressDragMenu(true, inside({hidden:true}), null, doc), false)
  assert.equal(suppressDragMenu(true, unrelatedControl, link, doc), false)
  assert.equal(suppressDragMenu(false, inside(link), link, doc), false)
})

test('retargeted native menu is cancelled only during an active connected edit gesture', () => {
  for (const target of [doc, doc.defaultView, body]) {
    assert.equal(suppressDragMenu(true, target, link, doc), true)
    assert.equal(suppressDragMenu(true, target, widget, doc), true)
    assert.equal(suppressDragMenu(true, target, null, doc), false)
    assert.equal(suppressDragMenu(false, target, widget, doc), false)
  }
  assert.equal(suppressDragMenu(true, doc, {isConnected:false}, doc), false)
})

test('a page-retargeted menu after pointercancel uses a real drag-tile hit, not a global guard', () => {
  const page = {
    ...doc, body, documentElement: {},
    elementFromPoint: (x, y) => x === 55 && y === 130 ? inside(widget) : unrelatedControl,
  }
  assert.equal(suppressDragMenu(true, page.body, null, page, {clientX:55, clientY:130}), true)
  assert.equal(suppressDragMenu(true, page, null, page, {clientX:55, clientY:130}), true)
  assert.equal(suppressDragMenu(true, unrelatedControl, null, page, {clientX:55, clientY:130}), false)
  assert.equal(suppressDragMenu(true, page.body, null, page, {clientX:55, clientY:131}), false)
  assert.equal(suppressDragMenu(true, page.body, null, page, {clientX:0, clientY:0}), false)
  assert.equal(suppressDragMenu(false, page.body, null, page, {clientX:55, clientY:130}), false)
})
