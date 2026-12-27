import test from 'node:test'
import assert from 'node:assert/strict'
import { card, kinds, fresh, type Card } from '../src/model.ts'
import { canvasPatch } from '../src/groups.ts'
import { parse } from '../src/schema.ts'
import {
  canResize,
  dragSize,
  resizePatch,
  minimumSize,
  mapSizePatch,
  sizedTree,
  sizeLimit,
} from '../src/resize.ts'

test('Every unlocked card type resizes from the same origin, including maps', () => {
  for (const kind of kinds) {
    const c = card({ kind, x: -800, y: 20, w: 420, h: 310 })
    for (const map of [false, true]) {
      const min = minimumSize(c, map)
      const locked = { ...c, locked: true }
      assert.equal(canResize(c, map), true)
      assert.deepEqual(dragSize(c, 10, 5, 0.25, min, map), { w: 460, h: 330 })
      assert.deepEqual(dragSize(c, 80, 40, 2, min, map), { w: 460, h: 330 })
      assert.deepEqual(dragSize(locked, 80, 40, 2, min, map), {})
      assert.deepEqual(dragSize(c, -900, -900, 1, min, map), min)
    }
    assert.equal(c.w, 420)
  }
  const folded = card({ kind: 'group', meta: { frame: true, folded: true } })
  assert.equal(canResize(folded, false), false)
})

test('Protect media and timeline controls, preserve untouched dimensions and skip no-ops', () => {
  assert.deepEqual(minimumSize(card({ kind: 'pdf' }), false), { w: 230, h: 175 })
  assert.ok(minimumSize(card({ kind: 'clip', mediaType: 'audio' }), false).w >= 210)
  assert.ok(minimumSize(card({ kind: 'video' }), false).h >= 155)
  assert.ok(minimumSize(card({ kind: 'timeline' }), false).w >= 320)
  const c = card({ w: 270.45, h: 180.82 })
  const min = minimumSize(c, false)
  assert.deepEqual(dragSize(c, 0, 0, 1, min, false), {})
  assert.deepEqual(resizePatch(c, { w: 312.55, h: 180.82 }, min, false), { w: 313, h: 180.82 })
  assert.deepEqual(resizePatch(c, { w: Infinity, h: 1e10 }, min, false), { w: c.w, h: sizeLimit })
})

test('Resizing a classic timeline scales marker positions along its axis only', () => {
  for (const direction of ['v', 'h']) {
    const c = card({
      kind: 'timeline',
      w: 500,
      h: 600,
      meta: { direction, timestamps: [{ x: 125, y: 150, linkedGroupId: 'ref' }] },
    })
    const patch = resizePatch(c, { w: 1000, h: 300 }, minimumSize(c, false), false)
    assert.deepEqual(patch.meta?.timestamps, [
      { x: direction === 'v' ? 125 : 250, y: direction === 'v' ? 75 : 150, linkedGroupId: 'ref' },
    ])
    assert.deepEqual(c.meta?.timestamps, [{ x: 125, y: 150, linkedGroupId: 'ref' }])
  }
})

test('A group can grow to capture a free card and shrink to release it without moving any card', () => {
  const frame = card({ id: 'g', kind: 'group', w: 430, h: 325, meta: { frame: true } })
  const member = card({ groupId: 'g', x: 35, y: 75 })
  const outside = card({ x: 480, y: 90 })
  const original = { ...fresh(), cards: [frame, member, outside] }
  const min = minimumSize(frame, false, original.cards)
  assert.deepEqual(min, { w: 240, h: 108 })
  const result = canvasPatch(original, new Map([['g', dragSize(frame, 51, 0, 1, min, false)]]), true)
  assert.equal(result.cards[2].groupId, 'g')
  assert.equal(result.cards[1].groupId, 'g')
  assert.equal(original.cards[2].groupId, undefined)
  assert.equal(original.cards[0].w, 430)
  const shrink = dragSize(result.cards[0], -999, -999, 0.5, min, false)
  const smaller = canvasPatch(result, new Map([['g', shrink]]), true)
  assert.deepEqual(smaller.cards[0], { ...frame, ...min })
  assert.equal(smaller.cards[1], member)
  assert.deepEqual(smaller.cards[2], { ...outside, groupId: '' })
  assert.equal(result.cards[2].groupId, 'g')
})

test('Mind-map sizes persist through JSON, keep freeform dimensions and avoid overlapping the next nodes', () => {
  const source = card({ id: 'a', meta: { keep: true }, x: 932, y: -660 })
  const resized = { ...source, ...mapSizePatch(source, { w: 570, h: 340 }), locked: true }
  const cards = [resized, card({ id: 'b', parentId: 'a' }), card({ id: 'c' })]
  const roundtrip = parse(JSON.parse(JSON.stringify({ ...fresh(), cards })), 'board.json')
  const result = sizedTree(roundtrip.cards, roundtrip.edges)
  const byId = (id: string): Card => result.cards.find((c) => c.id === id)!
  const a = byId('a')
  assert.equal(a.w, 570)
  assert.equal(a.h, 340)
  assert.equal(a.meta?.keep, true)
  assert.ok(byId('b').x > a.x + a.w)
  assert.ok(byId('c').y > a.y + a.h)
  assert.equal(roundtrip.cards[0].w, source.w)
  assert.equal(roundtrip.cards[0].x, 932)
  assert.equal(roundtrip.cards[0].y, -660)
  assert.deepEqual(mapSizePatch(resized, { w: 700, h: 100 }), {})
})
