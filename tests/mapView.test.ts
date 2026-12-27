import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrangeMap, mapModes, mapChoice } from '../src/mapView'
import { newsroom } from '../src/newsroom'
import { card, type Card, type Edge } from '../src/model'

function separate(nodes: Card[]) {
  for (const [i, a] of nodes.entries())
    for (const b of nodes.slice(i + 1)) {
      assert.ok(
        a.x + a.w <= b.x || a.x >= b.x + b.w || a.y + a.h <= b.y || a.y >= b.y + b.h,
        a.title + ' overlaps ' + b.title,
      )
    }
}
test('Mind map filters by actual file type and includes only immediate context, without editing the canvas', () => {
  const b = newsroom()
  const backup = structuredClone(b)
  for (const mode of Object.keys(mapModes) as (keyof typeof mapModes)[]) {
    for (const context of [true, false]) {
      const graph = arrangeMap(b.cards, b.edges, { mode, context })
      const ids = new Set(graph.cards.map((c) => c.id))
      assert.equal(ids.size, graph.cards.length)
      separate(graph.cards)
      for (const edge of graph.edges) assert.ok(ids.has(edge.from) && ids.has(edge.to))
      if (!context) assert.deepEqual(graph.matches, ids)
      if (mode === 'pdf')
        assert.deepEqual(graph.cards.map((c) => c.kind).sort(), context ? ['claim', 'pdf'] : ['pdf'])
      if (mode === 'video')
        assert.deepEqual(
          graph.cards.map((c) => c.kind).sort(),
          context ? ['clip', 'group', 'video'] : ['clip', 'video'],
        )
      if (mode === 'image' && !context)
        assert.deepEqual(graph.cards.map((c) => c.kind).sort(), ['image', 'shot'])
    }
  }
  assert.deepEqual(b, backup)
})
test('Focus shows one-hop relationships, including evidence, even if previously collapsed', () => {
  const b = newsroom()
  const claim = b.cards.find((n) => n.kind === 'claim')!
  b.cards.forEach((c) => (c.collapsed = true))
  const focus = arrangeMap(b.cards, b.edges, { mode: 'video', context: false }, claim.id)
  assert.deepEqual(focus.cards.map((c) => c.kind).sort(), ['claim', 'pdf', 'quote'])
  assert.equal(focus.focusTitle, claim.title)
  assert.ok(b.cards.every((n) => n.collapsed))
})
test('Derived guides never replace real links or invent project edges', () => {
  const a = card({ kind: 'group', meta: { frame: true } }),
    b = card({ groupId: a.id }),
    c = card({ meta: { sourceId: b.id }, parentId: b.id })
  const links: Edge[] = [{ id: 'real', from: b.id, to: c.id, label: 'Supports' }]
  const graph = arrangeMap([a, b, c], links, { mode: 'linked', context: true })
  assert.equal(links.length, 1)
  assert.equal(graph.edges.filter((e) => e.guide === 'Group').length, 1)
  assert.equal(graph.edges.filter((e) => e.label === 'Supports' && !e.guide).length, 1)
  assert.equal(graph.edges.length, 2)
  assert.equal(b.parentId, undefined)
})
test('Empty, isolated and cyclic maps handle oversized thumbnails, bad storage and filtered-out parents', () => {
  const a = card({
      kind: 'image',
      assetId: 'one',
      mediaType: 'image',
      meta: { mapSize: { w: 530, h: 450 } },
    }),
    b = card({ kind: 'video', assetId: 'two', mediaType: 'video' })
  assert.equal(arrangeMap([], [], mapChoice(null)).cards.length, 0)
  assert.deepEqual(mapChoice('???'), { mode: 'linked', context: true })
  assert.equal(arrangeMap([a, b], [], mapChoice(null)).cards.length, 2)
  b.parentId = a.id
  a.parentId = b.id
  const result = arrangeMap([a, b], [], mapChoice(null))
  assert.equal(result.cards.length, 2)
  separate(result.cards)
  assert.equal(result.cards.find((c) => c.id === a.id)?.w, 530)
  assert.equal(arrangeMap([a, b], [], { mode: 'video', context: false }).cards.length, 1)
})

test('Media filters reveal assets under folded branches without changing the full map', () => {
  const b = newsroom()
  b.cards.forEach((c) => (c.collapsed = true))
  const out = arrangeMap(b.cards, b.edges, { mode: 'assets', context: true })
  assert.equal(out.matches.size, 6)
  assert.equal(out.expandable, false)
  assert.equal(out.cards.filter((c) => out.matches.has(c.id)).length, 6)
  assert.ok(b.cards.every((c) => c.collapsed))
  assert.equal(arrangeMap(b.cards, b.edges, mapChoice(null)).expandable, true)
})
