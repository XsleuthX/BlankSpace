import test from 'node:test'
import assert from 'node:assert/strict'
import { card } from '../src/model.ts'
import { newsroom } from '../src/newsroom.ts'
import { childPosition } from '../src/placement.ts'

test('adding a second shot in the newsroom clears the opening script', () => {
  const { cards } = newsroom()
  const scene = cards.find((c) => c.title === 'Scene 01 · Last train')!
  const script = cards.find((c) => c.title === 'Opening voiceover')!
  const shot = card({ kind: 'shot', parentId: scene.id, w: 300, h: 218 })
  const position = childPosition(cards, scene, shot)
  assert.deepEqual(position, { x: scene.x + scene.w + 92, y: script.y + script.h + 32 })
  cards.push({ ...shot, ...position })
  assert.deepEqual(childPosition(cards, scene, card()), { x: position.x, y: position.y + shot.h + 32 })
})

test('keeps the parent row or the lowest sibling even if the sibling moved sideways', () => {
  const parent = card({ x: -392, y: -240, w: 100 })
  const child = card({ parentId: parent.id, x: -200, y: 300 })
  const sibling = card({ parentId: parent.id, x: 500, y: -420, h: 100 })
  const cards = [parent, sibling, child]
  assert.deepEqual(childPosition(cards, parent, child), { x: -200, y: -240 })
  sibling.y = -200
  assert.deepEqual(childPosition(cards, parent, child), { x: -200, y: -68 })
})

test('scans overlapping cards in geometric order and uses the first full gap without reordering cards', () => {
  const parent = card({ x: -192, w: 100 })
  const child = card({ w: 300, h: 150 })
  const cards = [
    card({ x: 299, y: 240, h: 60 }),
    card({ x: 300, y: 320, h: 520 }),
    card({ x: -100, w: 100, y: 320, h: 520 }),
    card({ x: 90, y: 514, h: 50 }),
    card({ x: -100, w: 101, y: -20, h: 120 }),
    parent,
  ]
  const before = structuredClone(cards)
  assert.deepEqual(childPosition(cards, parent, child), { x: 0, y: 332 })
  assert.deepEqual(cards, before)
  assert.deepEqual(childPosition(cards, parent, { ...child, h: 151 }), { x: 0, y: 596 })
})

test('ignores containing frames but respects their members and unrelated frames', () => {
  const outer = card({ kind: 'group', w: 1200, h: 890 })
  const inner = card({ kind: 'group', w: 900, h: 700, groupId: outer.id })
  const parent = card({ w: 108, groupId: inner.id })
  const child = card({ w: 100, h: 90 })
  const member = card({ groupId: inner.id, x: 230, y: 50, h: 60 })
  const cards = [outer, inner, parent, member]
  assert.deepEqual(childPosition(cards, parent, child), { x: 200, y: 142 })
  cards.push(card({ kind: 'group', x: 250, y: 160, h: 200 }))
  assert.deepEqual(childPosition(cards, parent, child), { x: 200, y: 392 })
  outer.groupId = inner.id
  assert.deepEqual(childPosition(cards, parent, child), { x: 200, y: 392 })
})
