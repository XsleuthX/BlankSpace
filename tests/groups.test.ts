import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canvasLayout,
  canvasPatch,
  captureAssignments,
  captureTargets,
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
test('Nested groups prevent cycles, preserve collapsed members and release only cards outside a resize', () => {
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
  const smaller = canvasPatch({ ...fresh(), cards: c }, new Map([[i.group.id, { w: 240, h: 108 }]]), true)
  assert.equal(get(smaller.cards, i.group.id).w, 240)
  assert.equal(get(smaller.cards, 'a').groupId, i.group.id)
  assert.equal(get(smaller.cards, 'b').groupId, '')
  assert.equal(get(smaller.cards, i.group.id).groupId, o.group.id)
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

test('A moving frame catches a partial overlap without moving the target on release', () => {
  const badge = { sourceId: 'interview' }
  const g = { ...frame(), x: -800 }
  const q = card({
    id: 'new',
    kind: 'quote',
    title: 'Evidence',
    x: 515,
    y: 120,
    w: 190,
    h: 90,
    parentId: 'story',
    meta: badge,
    start: 42,
    end: 46,
  })
  const old = card({ id: 'old', x: -725, y: 104, groupId: g.id })
  const b = {
    ...fresh(),
    cards: [g, old, q, card({ id: 'story', x: 1500 })],
    edges: [{ id: 'wire', from: 'old', to: 'new', c1: { x: -618, y: 182 }, c2: { x: 580, y: 172 } }],
  }
  const original = structuredClone(b)
  const patch = new Map([
    [g.id, { x: 0, y: 0 }],
    [old.id, { x: 75, y: 104 }],
  ])
  const preview = captureAssignments(b.cards, patch)
  assert.deepEqual([...preview], [['new', 'frame']])
  const released = canvasPatch(b, patch)
  const updated = get(released.cards, g.id)
  assert.equal(get(released.cards, old.id).x, 75)
  assert.deepEqual(get(released.cards, q.id), { ...q, groupId: g.id })
  assert.ok(updated.x + updated.w >= q.x + q.w + 24)
  assert.deepEqual(released.edges[0].c1, { x: 182, y: 182 })
  assert.deepEqual(released.edges[0].c2, b.edges[0].c2)
  assert.deepEqual(b, original, 'one board snapshot still restores geometry, membership and links')

  const movedAgain = canvasPatch(released, new Map([[g.id, { x: 24, y: 36 }]]))
  assert.equal(get(movedAgain.cards, q.id).x, 539)
  assert.equal(get(movedAgain.cards, q.id).y, 156)
  assert.deepEqual(movedAgain.edges[0].c2, { x: 604, y: 208 })
  assert.equal(get(movedAgain.cards, q.id).parentId, 'story')
  assert.equal(get(movedAgain.cards, q.id).meta, badge)
  assert.equal(get(released.cards, q.id).x, 515)
})

test('Resize adds only touching cards in the preview, with no cascading fit or stale candidates', () => {
  const cards = [
    frame(),
    card({ id: 'right', x: 600, y: 175, w: 200, h: 100 }),
    card({ id: 'bottom', x: 20, y: 479.5, w: 100, h: 80 }),
    card({ id: 'neighbour', x: 625, y: 320, w: 90, h: 50 }),
  ]
  const b = { ...fresh(), cards }
  const resize = new Map([['frame', { w: 600, h: 480 }]])
  const ids = [...captureAssignments(cards, resize).keys()]
  assert.deepEqual(ids, ['right', 'bottom'])
  const released = canvasPatch(b, resize, true)
  assert.deepEqual(
    released.cards.filter((c) => c.groupId === 'frame').map((c) => c.id),
    ids,
  )
  assert.equal(released.cards[0].x + released.cards[0].w, 824)
  assert.equal(released.cards[0].h, 583.5)
  assert.equal(get(released.cards, 'neighbour').groupId, undefined)
  assert.deepEqual([...captureAssignments(cards, new Map([['frame', { w: 580, h: 455 }]]))], [])
  assert.equal(
    canvasPatch(b, new Map([['frame', { w: 580, h: 455 }]]), true).cards.some((c) => c.groupId),
    false,
  )
})

test('Touching another group, a locked card or a grouped member cannot capture or nest them', () => {
  const outer = { ...frame('other'), x: 400, y: -30, w: 900, h: 600 }
  const cards = [
    frame(),
    outer,
    card({ id: 'held', groupId: 'other', x: 650, y: 185 }),
    card({ id: 'locked', locked: true, x: 640, y: 195 }),
    card({ id: 'free', x: 645, y: 190 }),
  ]
  const patch = new Map([['frame', { x: 555, y: 20 }]])
  const changed = canvasPatch({ ...fresh(), cards }, patch)
  assert.deepEqual([...captureAssignments(cards, patch)], [['free', 'frame']])
  assert.deepEqual(
    captureTargets(cards, { ...cards[0], x: 555, y: 20 }).map((c) => c.id),
    ['free'],
  )
  assert.equal(changed.cards[0].groupId, undefined)
  assert.equal(changed.cards[1], outer)
  assert.equal(changed.cards[2].groupId, 'other')
  assert.equal(changed.cards[3].groupId, undefined)
  assert.equal(changed.cards[4].groupId, 'frame')
  for (const other of [
    { ...frame(), locked: true },
    { ...frame(), meta: { frame: true, folded: true } },
  ]) {
    assert.deepEqual(captureTargets(cards, { ...other, x: 555 }), [])
    assert.equal(captureAssignments([other, ...cards.slice(1)], patch).size, 0)
    assert.equal(
      get(canvasPatch({ ...fresh(), cards: [other, ...cards.slice(1)] }, patch).cards, 'free').groupId,
      undefined,
    )
  }
})

test('Workflow scope restricts automatic capture while omitted members still follow a frame', () => {
  const g = frame(),
    child = { ...frame('child'), groupId: g.id, x: 50, y: 80, w: 335, h: 280 }
  const cards = [
    g,
    child,
    card({ id: 'nested', groupId: child.id, x: 80, y: 155 }),
    card({ id: 'hidden', x: 820, y: 50 }),
    card({ id: 'inScope', x: 920, y: 100 }),
  ]
  const visible = [g, cards[4]]
  const b = { ...fresh(), cards }
  const patch = new Map([[g.id, { x: 700, y: 0 }]])
  const result = canvasPatch(b, patch, false, visible)
  assert.equal(get(result.cards, 'hidden').groupId, undefined)
  assert.equal(get(result.cards, 'inScope').groupId, g.id)
  assert.equal(get(result.cards, 'nested').x, 780)
  assert.equal(get(result.cards, 'child').x, 750)
  assert.equal(get(result.cards, 'child').groupId, g.id)
})

test('No-op and multi-selection drags avoid attaching peers and give a target to one frame only', () => {
  const g = frame()
  const small = { ...frame('small'), x: 500, w: 300, h: 250 }
  const untouched = card({ id: 'still', x: 40, y: 60 })
  const selected = card({ id: 'selected', x: 45, y: 62 })
  const cards = [g, small, untouched, selected]
  const idle = new Map([[g.id, { x: 0, y: 0 }]])
  assert.equal(captureAssignments(cards, idle).size, 0)
  const patch = new Map([
    [g.id, { x: 10, y: 0 }],
    [small.id, { x: 20, y: 5 }],
    [selected.id, { x: 50, y: 65 }],
  ])
  assert.deepEqual([...captureAssignments(cards, patch)], [['still', 'small']])
  const result = canvasPatch({ ...fresh(), cards }, patch)
  assert.equal(get(result.cards, 'still').groupId, small.id)
  assert.equal(get(result.cards, 'selected').groupId, undefined)
})

test('Dragging a nested group uses only its outermost moving frame as the collector', () => {
  const parent = frame(),
    nested = { ...frame('inner'), groupId: parent.id, x: 35, y: 66, w: 255, h: 160 }
  const cards = [parent, nested, card({ id: 'free', x: 835, y: 112 })]
  const patch = new Map([
    [parent.id, { x: 750 }],
    [nested.id, { x: 785 }],
  ])
  assert.deepEqual([...captureAssignments(cards, patch)], [['free', parent.id]])
  const result = canvasPatch({ ...fresh(), cards }, patch)
  assert.equal(get(result.cards, 'free').groupId, parent.id)
  assert.equal(get(result.cards, nested.id).x, 785)
  assert.equal(get(result.cards, nested.id).groupId, parent.id)
})
