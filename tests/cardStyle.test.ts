import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, kinds, remap } from '../src/model'
import { parse } from '../src/schema'
import {
  appearanceProps,
  contrast,
  readableInk,
  readStyle,
  schemes,
  styledCard,
  styleChanges,
  typefaces,
} from '../src/cardStyle'

test('All card kinds keep typography, colour and distinct editor data after duplication and import', () => {
  const cards = kinds.map((kind) =>
    card({ kind, title: kind, meta: { frame: kind === 'group', credit: kind, sourceName: 'archive' } }),
  )
  const changes = styleChanges(cards, { ...schemes[2], face: 'serif', size: 22, bold: true, italic: true })
  assert.equal(changes.size, kinds.length)
  const styled = cards.map((c) => ({ ...c, ...changes.get(c.id) }))
  const copies = remap(styled, []).cards
  const restored = parse(JSON.parse(JSON.stringify({ ...fresh(), cards: copies })), 'board.json').cards
  assert.equal(restored.length, kinds.length)
  for (const c of restored) {
    assert.deepEqual(readStyle(c), {
      fill: '#ffdeda',
      accent: '#d44850',
      ink: '#70202f',
      face: 'serif',
      size: 22,
      bold: true,
      italic: true,
    })
    assert.equal(c.meta?.credit, c.kind)
    assert.equal(c.meta?.sourceName, 'archive')
    assert.match(appearanceProps(c)['data-card-style']!, /fill ink accent font size weight slant/)
  }
  assert.equal(cards[0].color, undefined)
  assert.equal(cards[0].meta?.fontSize, undefined)
})

test('A batch style change only touches edited fields and skips individually locked cards', () => {
  const cards = [
    card({ kind: 'note', color: '#eeeeee', groupId: 'locked-frame', meta: { credit: 'A', fontSize: 14 } }),
    card({ kind: 'image', color: '#009922', meta: { credit: 'B', fontSize: 24 } }),
    card({ kind: 'pdf', locked: true }),
  ]
  assert.equal(styleChanges(cards, {}).size, 0)
  const changes = styleChanges(cards, { italic: true })
  assert.equal(changes.size, 2)
  assert.ok(!changes.has(cards[2].id))
  for (const c of cards.slice(0, 2)) {
    const patch = changes.get(c.id)!
    assert.deepEqual(Object.keys(patch).sort(), ['color', 'meta'])
    assert.deepEqual(patch.meta, { ...c.meta, fontStyle: 'italic' })
    assert.equal(patch.color, c.color)
  }
})

test('A group keeps separate fill and stroke, while reset leaves members and non-style metadata alone', () => {
  const frame = card({
    kind: 'group',
    color: '#7045ac',
    meta: { frame: true, folded: true, mapSize: { w: 300, h: 110 } },
  })
  const painted = {
    ...frame,
    ...styledCard(frame, { fill: '#eef2ff', accent: '#058362', face: 'mono', italic: true }),
  }
  assert.equal(painted.color, '#058362')
  assert.equal(readStyle(painted).fill, '#eef2ff')
  assert.deepEqual(styledCard(painted, { reset: true }), { color: undefined, meta: frame.meta })
  const axis = card({ kind: 'timeline', color: '#dc492e', meta: { direction: 'v' } })
  assert.equal(readStyle(axis).accent, '#dc492e')
  assert.equal(readStyle(axis).fill, undefined)
})

test('Every built-in scheme and automatic text colour has readable contrast', () => {
  for (const s of schemes) assert.ok(contrast(s.fill, s.ink) >= 4.5)
  for (let i = 0; i < 256; i++) {
    const fill = '#' + i.toString(16).padStart(2, '0').repeat(3)
    assert.ok(contrast(fill, readableInk(fill)) >= 4.5)
  }
  const dark = card({ color: '#272236', meta: { textColor: '#121212' } })
  const fixed = { ...dark, ...styledCard(dark, { ink: null }) }
  assert.equal(readStyle(fixed).ink, undefined)
  assert.match(JSON.stringify(appearanceProps(fixed)), /#ffffff/)
})

test('Custom styles retain classic fields, with unsafe colours, font strings and sizes excluded from CSS', () => {
  const legacy = card({
    meta: {
      fontFamily: "Georgia, 'Times New Roman'",
      fontWeight: '700',
      fontSize: 32,
      textColor: '#1E3B62',
    },
  })
  assert.equal(readStyle(legacy).face, 'serif')
  assert.equal(readStyle(legacy).bold, true)
  assert.equal(readStyle(legacy).size, 32)
  assert.equal(readStyle(legacy).ink, '#1e3b62')
  const bad = card({
    color: 'inherit',
    meta: {
      textColor: 'url(red)',
      fontFamily: 'url(https://invalid)',
      fontSize: '64px',
      accentColor: 'var(--evil)',
      fontWeight: {},
    },
  })
  assert.deepEqual(appearanceProps(bad), {})
  for (const face of Object.keys(typefaces)) {
    const c = card({ meta: { fontFamily: face } })
    assert.equal(readStyle(c).face, face)
    assert.ok(appearanceProps(c).style)
  }
})
