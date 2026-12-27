import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canvasLayout,
  canvasPatch,
  erase,
  fitFrame,
  frameSelection,
  members,
  migrateGroups,
  moving,
  reassign,
} from '../src/groups.ts'
import { card, fresh, remap, type Card } from '../src/model.ts'
import { timelineDefaults } from '../src/timeline.ts'
import { combine, parse } from '../src/schema.ts'
const notes = () => [
  card({ id: 'a', title: 'Story', x: -310 }),
  card({ id: 'b', title: 'Quote', x: 90, parentId: 'a', kind: 'quote' }),
  card({ id: 'c', x: 990 }),
]
const frame = (id = 'frame') => card({ kind: 'group', meta: { frame: true }, id, w: 520, h: 430 })
const get = (set: Card[], id: string) => set.find((n) => n.id === id)!
test('Wrap a selection without disturbing its mind map. Ungroup releases the children and their links.', () => {
  const prior = notes()
  const { cards, group } = frameSelection(prior, ['a', 'b'])
  assert.equal(group.x, -334)
  assert.equal(get(cards, 'b').parentId, 'a')
  assert.equal(get(cards, 'c').groupId, undefined)
  assert.deepEqual([...members(cards, [group.id])], [group.id, 'a', 'b'])
  const b = { ...fresh(), cards, edges: [{ from: 'a', to: 'b', id: 'e' }] }
  const r = erase(b, [group.id])
  assert.equal(get(r.cards, 'b').parentId, 'a')
  assert.equal(get(r.cards, 'a').groupId, '')
  assert.equal(r.edges[0].from, 'a')
  assert.equal(prior[0].groupId, undefined)
})
test('Dropping a card into the frame attaches it. Crossing back out detaches it in a single transaction.', () => {
  const b = { ...fresh(), cards: [frame(), card({ id: 'a', x: 920 })] }
  const join = canvasPatch(b, new Map([['a', { x: 50, y: 100 }]]))
  assert.equal(get(join.cards, 'a').groupId, 'frame')
  const leave = canvasPatch(join, new Map([['a', { x: 830 }]]))
  assert.equal(get(leave.cards, 'a').groupId, '')
  assert.equal(b.cards[1].x, 920)
})
test('Nested groups prevent cycles and membership survives collapse, expanding and resizing', () => {
  const i = frameSelection(notes(), ['a', 'b']),
    o = frameSelection(i.cards, [i.group.id, 'c'])
  const c = o.cards
  assert.equal(members(c, [o.group.id]).size, 5)
  assert.equal(reassign(c, [o.group.id], i.group.id), c)
  const folded = c.map((n) => (n.id === i.group.id ? { ...n, meta: { ...n.meta, folded: true } } : n))
  const display = canvasLayout(folded, [{ from: 'a', to: 'c', id: 'wire' }])
  assert.equal(display.cards.length, 3)
  assert.equal(display.edges[0].from, i.group.id)
  assert.equal(moving(folded, [o.group.id]).size, 5)
  const moved = canvasPatch(
    { ...fresh(), cards: folded },
    new Map(folded.map((n) => [n.id, { x: n.x + 25, y: n.y + 20 }])),
  )
  assert.equal(get(moved.cards, 'a').x, -285)
  assert.equal(get(moved.cards, 'b').groupId, i.group.id)
  assert.equal(canvasLayout(c, []).cards.length, 5)
  const smaller = canvasPatch({ ...fresh(), cards: c }, new Map([[i.group.id, { w: 80, h: 50 }]]), true)
  assert.ok(get(smaller.cards, i.group.id).w >= i.group.w)
  const release = erase({ ...fresh(), cards: c }, [i.group.id])
  assert.equal(get(release.cards, 'a').groupId, o.group.id)
})
test('Legacy parent-based grouping is migrated, explicit opt-out survives reload and cycles are repaired', () => {
  const old = migrateGroups([
    frame(),
    card({ id: 'linked', parentId: 'frame' }),
    card({ id: 'free', parentId: 'frame', groupId: '' }),
  ])
  assert.equal(old[1].groupId, 'frame')
  assert.equal(old[2].groupId, '')
  const repaired = migrateGroups([
    { ...frame('x'), groupId: 'y' },
    { ...frame('y'), groupId: 'x' },
  ])
  assert.equal(repaired[1].groupId, '')
  const locked = [frame(), card({ locked: true, x: 1000 })]
  assert.equal(reassign(locked, [locked[1].id], 'frame')[1].groupId, undefined)
  assert.equal(fitFrame([frame()], 'frame').length, 1)
})
test('Snapshots and duplicates keep timeline attachments bound to the right copy of a grouped card', () => {
  const event = card({
    ...timelineDefaults(),
    id: 'event',
    meta: { timelineMode: 'media', events: [{ id: 'ev', when: '12', cardIds: ['a'] }] },
  })
  const x = frameSelection([event, ...notes()], ['a', 'event'])
  const b = { ...fresh(), cards: x.cards }
  const back = parse(JSON.parse(JSON.stringify(b)), 'test.json')
  const merged = combine(b, back, true)
  const copy = merged.cards.slice(b.cards.length)
  const linked = (t: Card) => (t.meta!.events as { cardIds: string[] }[])[0].cardIds
  assert.equal(copy[0].groupId, copy.at(-1)?.id)
  assert.deepEqual(linked(copy[0]), [copy[1].id])
  assert.deepEqual(linked(remap([event], [], 12, 12, true).cards[0]), ['a'])
  assert.deepEqual(linked(remap([event], []).cards[0]), [])
  assert.notEqual(copy[1].id, 'a')
})
import { openPosition, grid } from '../src/model.ts'
test('A timeline dropped from the toolbar cannot obscure an imported interview grid', () => {
  const items = grid(Array.from({ length: 19 }, () => card({ w: 290, h: 242 })))
  const n = card({ ...timelineDefaults(), x: 310, y: 553 })
  const placed = openPosition(items, n)
  assert.ok(
    items.every(
      (c) =>
        placed.x + n.w + 38 <= c.x ||
        placed.x >= c.x + c.w + 38 ||
        placed.y + n.h + 38 <= c.y ||
        placed.y >= c.y + c.h + 38,
    ),
  )
  const free = { ...n, x: -880, y: 0 }
  assert.deepEqual(openPosition(items, free), { x: -880, y: 0 })
  assert.deepEqual(openPosition(items, { ...n, ...placed }), placed)
})
