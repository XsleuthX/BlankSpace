import assert from 'node:assert/strict'
import test from 'node:test'
import { card, fresh, type Card } from '../src/model.ts'
import {
  canvasLayout,
  canvasPatch,
  captureAssignments,
  captureTargets,
  dropTarget,
  erase,
  fitFrame,
  frameSelection,
  groupLocks,
  isLocked,
  lockedByGroup,
  moving,
  reassign,
} from '../src/groups.ts'
import { canResize, dragSize, mapSizePatch, minimumSize, resizePatch, sizedTree } from '../src/resize.ts'

function frame(id: string, overrides: Partial<Card> = {}) {
  return card({ id, title: id, kind: 'group', meta: { frame: true }, w: 900, h: 700, ...overrides })
}
function scene() {
  const outer = frame('Interview research', { locked: true })
  const inner = frame('Sources', { groupId: outer.id, x: 50, y: 75, w: 550, h: 545 })
  const clip = card({ id: 'clip', kind: 'video', x: 100, y: 150, groupId: inner.id, mediaType: 'video' })
  const axis = card({
    id: 'axis',
    kind: 'timeline',
    x: 100,
    y: 390,
    groupId: inner.id,
    meta: { events: [{ id: 'm', ratio: 0.5 }] },
  })
  const pinned = card({ id: 'pinned', locked: true, x: 630, y: 120, groupId: outer.id })
  const free = card({ id: 'free', x: 1100, y: 200, parentId: outer.id, groupId: '' })
  const cards = [clip, pinned, axis, inner, free, outer]
  const board = {
    ...fresh(),
    cards,
    edges: [{ id: 'wire', from: 'clip', to: 'free', c1: { x: 410, y: 200 }, c2: { x: 970, y: 220 } }],
  }
  return { outer, inner, clip, axis, pinned, free, cards, board }
}
const get = (cards: Card[], id: string) => cards.find((c) => c.id === id)!

test('Inherited locks use groupId only and leave individual flags intact through unlock and undo', () => {
  const { outer, inner, clip, axis, pinned, free, cards } = scene()
  const snapshot = structuredClone(cards)
  const owners = groupLocks(cards)
  for (const c of [inner, clip, axis, pinned]) {
    assert.equal(owners.get(c.id), outer)
    assert.equal(isLocked(c, owners), true)
  }
  assert.match(lockedByGroup(outer), /Interview research/)
  assert.ok(!owners.has(outer.id))
  assert.ok(!owners.has(free.id), 'a mind-map child is independent of frame membership')
  const unlocked = cards.map((c) => (c === outer ? { ...c, locked: false } : c))
  const after = groupLocks(unlocked)
  assert.equal(after.size, 0)
  assert.equal(isLocked(pinned, after), true)
  assert.equal(isLocked(clip, after), false)
  assert.equal(groupLocks(cards).get(clip.id), outer)
  assert.deepEqual(cards, snapshot)
})

test('An independently locked nested group still protects its descendants when its parent unlocks', () => {
  const { outer, inner, clip, cards } = scene()
  const both = cards.map((c) => (c === inner ? { ...c, locked: true } : c))
  assert.equal(groupLocks(both).get(clip.id), outer)
  const unlocked = both.map((c) => (c === outer ? { ...c, locked: false } : c))
  const owners = groupLocks(unlocked)
  assert.equal(owners.get(clip.id)?.id, inner.id)
  assert.equal(owners.has(inner.id), false)
  assert.deepEqual([...moving(unlocked, [outer.id, clip.id])], [outer.id])
  const changed = canvasPatch(
    { ...fresh(), cards: unlocked },
    new Map([[outer.id, { x: 600, y: 600 }]]),
    false,
    [unlocked.at(-1)!],
  )
  assert.equal(get(changed.cards, inner.id).x, inner.x)
  assert.equal(get(changed.cards, clip.id), clip)
})

test('Only free peers move in mixed drags, including edge control points and filtered workflows', () => {
  const { outer, inner, clip, free, board, cards } = scene()
  const subset = [clip, free]
  const active = [outer.id, inner.id, clip.id, free.id]
  assert.deepEqual([...moving(cards, active)], [free.id])
  assert.deepEqual([...moving(subset, [clip.id, free.id], groupLocks(cards))], [free.id])
  const attempt = new Map(cards.map((c) => [c.id, { x: c.x + 80, y: c.y + 50 }]))
  const changed = canvasPatch(board, attempt, false, subset)
  for (const c of cards) if (c !== free) assert.equal(get(changed.cards, c.id), c)
  assert.equal(get(changed.cards, free.id).x, free.x + 80)
  assert.deepEqual(changed.edges[0].c1, board.edges[0].c1)
  assert.deepEqual(changed.edges[0].c2, { x: 1050, y: 270 })
  attempt.delete(free.id)
  assert.equal(
    canvasPatch(board, attempt, false, subset),
    board,
    'blocked gestures create no history entry',
  )
})

test('Frame capture, drop previews and direct membership changes cannot bypass a hidden locking ancestor', () => {
  const { inner, clip, free, board, cards } = scene()
  const visible = [inner, clip, free]
  const locks = groupLocks(cards)
  const near = { ...free, x: 130 }
  const expansion = new Map([[inner.id, { w: 1400 }]])
  assert.deepEqual(captureTargets(cards, { ...inner, w: 1400 }), [])
  assert.equal(captureAssignments(visible, expansion, locks).size, 0)
  assert.equal(canvasPatch(board, expansion, true, visible), board)
  assert.equal(dropTarget(visible, near, new Set(), locks), '')
  assert.equal(dropTarget(cards, near, new Set()), '')
  const attempted = canvasPatch(board, new Map([[free.id, { x: near.x }]]), false, visible)
  assert.equal(get(attempted.cards, free.id).groupId, '')
  assert.equal(reassign(cards, [free.id], inner.id), cards)
  assert.equal(reassign(cards, [clip.id], ''), cards)
  assert.equal(fitFrame(cards, inner.id, true), cards)
  assert.throws(() => frameSelection(cards, [inner.id, clip.id]), /unlocked/)
  const mixed = frameSelection(cards, [clip.id, free.id])
  assert.equal(get(mixed.cards, clip.id), clip)
  assert.equal(get(mixed.cards, free.id).groupId, mixed.group.id)
  assert.equal(erase(board, [inner.id, clip.id]), board)
})

test('Stale resize, keyboard dimensions and marker geometry are blocked on both map and canvas', () => {
  const { axis, clip, inner, cards, board } = scene()
  const locks = groupLocks(cards)
  for (const c of [axis, clip, inner]) {
    for (const map of [false, true]) {
      const min = minimumSize(c, map, cards)
      assert.equal(canResize(c, map, locks), false)
      assert.deepEqual(dragSize(c, 42, 10, 0.25, min, map, locks), {})
      assert.deepEqual(resizePatch(c, { w: c.w + 10, h: c.h }, min, map, locks), {})
      assert.deepEqual(mapSizePatch(c, { w: 420, h: 200 }, locks), {})
    }
  }
  assert.equal(canvasPatch(board, new Map([[axis.id, { w: 900, meta: { events: [] } }]]), true), board)
  const mapped = sizedTree([{ ...axis, meta: { ...axis.meta, mapSize: { w: 430, h: 160 } } }], []).cards[0]
  assert.equal(mapped.w, 430)
  assert.equal(canResize(mapped, true, locks), false)
})

test('Folding and undoing a lock are independent of marker and member visibility', () => {
  const { outer, inner, clip, cards, board } = scene()
  const folded = cards.map((c) => (c === outer ? { ...c, meta: { ...c.meta, folded: true } } : c))
  const visible = canvasLayout(folded, []).cards
  assert.equal(
    visible.some((c) => c === clip),
    false,
  )
  const patch = new Map([[inner.id, { x: 800 }]])
  const hidden = { ...board, cards: folded }
  assert.equal(canvasPatch(hidden, patch, false, visible), hidden)
  const unlocked = { ...board, cards: cards.map((c) => (c === outer ? { ...c, locked: false } : c)) }
  const moved = canvasPatch(unlocked, patch)
  assert.equal(get(moved.cards, clip.id).x, clip.x + 800 - inner.x)
  assert.equal(canvasPatch(board, patch), board, 'restoring the locked snapshot blocks the same patch')
})

test('Deep chains and unrepaired cycles terminate without a group inheriting its own lock', () => {
  const chain = Array.from({ length: 3000 }, (_, i) =>
    frame(String(i), { locked: i === 0, groupId: i ? String(i - 1) : '' }),
  )
  assert.equal(groupLocks([...chain].reverse()).get('2999'), chain[0])
  const cycle = [
    frame('a', { locked: true, groupId: 'b' }),
    frame('b', { groupId: 'a' }),
    card({ id: 'nested', groupId: 'b' }),
  ]
  const locks = groupLocks(cycle)
  assert.equal(locks.get('nested'), cycle[0])
  assert.equal(locks.has('a'), false)
})
