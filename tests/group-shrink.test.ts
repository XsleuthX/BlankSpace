import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, type Card } from '../src/model.ts'
import { canvasPatch, captureAssignments, moving, releaseTargets } from '../src/groups.ts'
import { dragSize, minimumSize, resizePatch, type Size } from '../src/resize.ts'
import { parse } from '../src/schema.ts'

const frame = (overrides: Partial<Card> = {}) =>
  card({ id: 'frame', kind: 'group', meta: { frame: true }, x: -70, y: -45, w: 960, h: 480, ...overrides })
const child = (id: string, x: number, y: number, extra: Partial<Card> = {}) =>
  card({ id, x, y, w: 100, h: 80, groupId: 'frame', ...extra })
const get = (cards: Card[], id: string) => cards.find((c) => c.id === id)!
const patch = (size: Size) => new Map([['frame', size]])

test('Corner or edge contact stays grouped, with a one-pixel gap enough for release on either axis', () => {
  const g = frame()
  const a = child('corner', 230, 155)
  const b = child('below', 0, 156)
  const c = child('after', 231, 0)
  const board = { ...fresh(), cards: [g, a, b, c] }
  const min = minimumSize(g, false, board.cards)
  const exact = resizePatch(g, { w: 300, h: 200 }, min, false)
  assert.deepEqual(
    releaseTargets(board.cards, g, exact).map((c) => c.id),
    ['below', 'after'],
  )
  assert.deepEqual(dragSize(g, -330, -140, 0.5, min, false), exact)
  const resized = canvasPatch(board, new Map([[g.id, exact]]), true)
  assert.deepEqual(resized.cards, [
    { ...g, w: 300, h: 200 },
    a,
    { ...b, groupId: '' },
    { ...c, groupId: '' },
  ])
  assert.deepEqual([...moving(resized.cards, ['frame'])], ['frame', 'corner'])
  const translated = canvasPatch(resized, new Map([['frame', { x: -120, y: -95 }]]))
  assert.deepEqual(translated.cards, [
    { ...g, w: 300, h: 200, x: -120, y: -95 },
    { ...a, x: 180, y: 105 },
    { ...b, groupId: '' },
    { ...c, groupId: '' },
  ])
  const smaller = canvasPatch(resized, patch({ w: 299, h: 200 }), true)
  assert.equal(get(smaller.cards, 'corner').groupId, '')
  assert.equal(get(smaller.cards, 'frame').w, 299)
  assert.equal(get(resized.cards, 'corner').groupId, 'frame')
})

test('Shrinking a filtered frame also releases omitted members, preserves links, and remains detached after export', () => {
  const g = frame()
  const a = child('inside', 0, 0)
  const b = child('outside', 320, 0, { parentId: g.id, meta: { sourceId: a.id } })
  const edges = [
    { id: 'wire', from: a.id, to: b.id, label: 'Supports', c1: { x: 40, y: 25 }, c2: { x: 280, y: 25 } },
  ]
  const board = { ...fresh(), cards: [g, a, b], edges }
  const original = structuredClone(board)
  const next = canvasPatch(board, patch({ w: 290, h: 480 }), true, [g, a])
  assert.deepEqual(next.cards[2], { ...b, groupId: '' })
  assert.deepEqual(next.edges, edges)
  assert.deepEqual(board, original)
  const loaded = parse(JSON.parse(JSON.stringify(next)), 'canvas.json')
  assert.equal(get(loaded.cards, b.id).groupId, '')
  assert.equal(get(loaded.cards, b.id).parentId, g.id)
  assert.equal(get(loaded.cards, b.id).meta?.sourceId, a.id)
  assert.equal(loaded.edges[0].to, b.id)
})

test('Release an excluded subgroup intact while capturing a new card on the growing axis', () => {
  const g = frame()
  const nested = frame({ id: 'inner', groupId: g.id, x: 230, y: 20, w: 460, h: 350 })
  const member = child('clip', 260, 90, { groupId: 'inner' })
  const newcomer = child('free', 95, 475, { groupId: undefined })
  const cards = [g, nested, member, newcomer]
  const size = { w: 290, h: 520 }
  assert.deepEqual([...captureAssignments(cards, patch(size))], [[newcomer.id, g.id]])
  assert.deepEqual(releaseTargets(cards, g, size), [nested])
  const next = canvasPatch({ ...fresh(), cards }, patch(size), true)
  assert.deepEqual(next.cards, [
    { ...g, ...size },
    { ...nested, groupId: '' },
    member,
    { ...newcomer, groupId: g.id },
  ])
  assert.deepEqual([...moving(next.cards, ['inner'])], ['inner', 'clip'])
  assert.deepEqual([...moving(next.cards, ['frame'])], ['frame', 'free'])
})

test('Pinned members set a contact floor, hidden locks and folded frames block stale shrink requests', () => {
  const g = frame()
  const pinned = child('held', 380.25, 270.5, { locked: true })
  const loose = child('loose', 650, 150)
  const cards = [g, pinned, loose]
  const min = minimumSize(g, false, cards)
  assert.deepEqual(min, { w: 451, h: 316 })
  const size = dragSize(g, -990, -990, 1, min, false)
  assert.deepEqual(releaseTargets(cards, g, size), [loose])
  const next = canvasPatch({ ...fresh(), cards }, new Map([[g.id, size]]), true)
  assert.equal(next.cards[1], pinned)
  assert.equal(next.cards[2].groupId, '')
  for (const frozen of [
    { ...g, locked: true },
    { ...g, meta: { frame: true, folded: true } },
  ]) {
    const stale = { ...fresh(), cards: [frozen, pinned, loose] }
    assert.deepEqual(releaseTargets(stale.cards, frozen, min), [])
    assert.equal(canvasPatch(stale, patch(min), true), stale)
  }
})
