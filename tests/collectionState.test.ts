import assert from 'node:assert/strict'
import test from 'node:test'
import {
  collectionKey,
  matchesFilter,
  moveInCollection,
  orderedIds,
  paletteColors,
  preferences,
  revealFilter,
  type Filter,
} from '../src/collectionState.ts'
import { groupLocks, isLocked } from '../src/groups.ts'
import { card } from '../src/model.ts'
import { newsroom } from '../src/newsroom.ts'

const { cards } = newsroom()
const names = (filter: Filter) => cards.filter((c) => matchesFilter(c, filter)).map((c) => c.title)

test('asset filters include shots and clips while card type stays independent', () => {
  assert.deepEqual(names('image'), ['Wide · Platform', 'Steam and amber light'])
  assert.deepEqual(names('video'), ['Platform · Camera 02', 'Departure · 3 s'])
  assert.deepEqual(names('audio'), ['Room tone · Test signal'])
  assert.deepEqual(names('pdf'), ['Field log'])
  assert.deepEqual(names('kind:shot'), ['Wide · Platform'])
  assert.deepEqual(names('kind:video'), ['Platform · Camera 02'])
  assert.equal(names('assets').length, 6)
  assert.equal(names('all').length, cards.length)
})

test('Visuals excludes text, audio, empty media cards and simple sources but includes usable palettes', () => {
  const swatch = card({ kind: 'reference', body: '#8040CA #0d3aea', meta: { palette: true } })
  assert.deepEqual(paletteColors(swatch), ['#8040CA', '#0d3aea'])
  assert.ok(matchesFilter(swatch, 'palette'))
  assert.ok(matchesFilter(swatch, 'visual'))
  assert.ok(!matchesFilter(swatch, 'assets'))
  for (const item of [
    card({ kind: 'source', url: 'https://example.org' }),
    card({ kind: 'image', mediaType: 'image' }),
    card({ kind: 'shot', body: 'Awaiting frame' }),
    card({ kind: 'reference', body: 'A note', meta: { palette: true } }),
    card({ kind: 'reference', body: '#abcdef' }),
    card({ kind: 'audio', mediaType: 'audio', assetId: 'track' }),
  ])
    assert.equal(matchesFilter(item, 'visual'), false)
  assert.equal(names('visual').length, 7)
  assert.ok(
    matchesFilter(
      card({ kind: 'clip', mediaType: 'video', url: 'https://example.org/show.mp4' }),
      'visual',
    ),
  )
})

test('stored preferences belong to one board and view and survive a JSON round trip', () => {
  const table = collectionKey('boardA', 'table')
  const mood = collectionKey('boardA', 'mood')
  assert.notEqual(table, mood)
  assert.notEqual(mood, collectionKey('boardB', 'mood'))
  const state = new Map([
    [
      mood,
      JSON.stringify({
        filter: 'kind:shot',
        order: 'title',
        query: 'train',
        descending: true,
        compact: true,
        page: 3,
        hidden: ['voice'],
        manual: ['film', 'photo'],
      }),
    ],
  ])
  assert.deepEqual(preferences('mood', JSON.parse(state.get(mood)!)), {
    filter: 'kind:shot',
    order: 'title',
    query: 'train',
    descending: true,
    compact: true,
    page: 3,
    hidden: ['voice'],
    manual: ['film', 'photo'],
  })
  assert.deepEqual(preferences('table', state.get(table)), {
    filter: 'all',
    order: 'manual',
    query: '',
    descending: false,
    compact: false,
    page: 0,
    hidden: [],
    manual: [],
  })
  assert.equal(preferences('mood').filter, 'visual')
})

test('malformed preferences use defaults and discard invalid ids', () => {
  assert.deepEqual(
    preferences('mood', {
      filter: 'toString',
      order: '__proto__',
      query: {},
      descending: 'yes',
      compact: 1,
      page: -10,
      manual: [33, '', 'a', 'a'],
      hidden: [null, 'z', {}, 'z'],
    }),
    { ...preferences('mood'), manual: ['a'], hidden: ['z'] },
  )
  assert.equal(preferences('table', { filter: ['visual'], order: ['group'] }).filter, 'all')
  assert.equal(
    preferences('table', { filter: 'kind:fake', order: 'manual', descending: true }).descending,
    false,
  )
})

test('new and removed cards reconcile with manual placement while canvas order stays intact', () => {
  const all = ['a', 'b', 'c', 'd'].map((id) => card({ id }))
  const original = structuredClone(all)
  assert.deepEqual(orderedIds(all, ['c', 'missing', 'c', 'a']), ['c', 'a', 'b', 'd'])
  assert.deepEqual(orderedIds(all, []), ['a', 'b', 'c', 'd'])
  assert.deepEqual(all, original)
})

test('moving a visual preserves locked, inherited, hidden, nonvisual and out-of-scope slots', () => {
  const photo = (id: string) => card({ id, kind: 'shot', mediaType: 'image', assetId: 'photo' })
  const board = [
    photo('a'),
    card({ id: 'note' }),
    photo('hidden'),
    { ...photo('pin'), locked: true },
    card({ id: 'frame', kind: 'group', locked: true }),
    { ...photo('inside'), groupId: 'frame' },
    photo('b'),
    photo('out'),
    photo('c'),
  ]
  const original = structuredClone(board)
  const locks = groupLocks(board)
  const allowed = board
    .filter((c) => matchesFilter(c, 'visual') && !['hidden', 'out'].includes(c.id) && !isLocked(c, locks))
    .map((c) => c.id)
  const ids = orderedIds(board, [])
  assert.deepEqual(allowed, ['a', 'b', 'c'])
  const reordered = moveInCollection(ids, allowed, 'a', 'c', true)
  assert.deepEqual(reordered, ['b', 'note', 'hidden', 'pin', 'frame', 'inside', 'c', 'out', 'a'])
  assert.deepEqual(moveInCollection(reordered, allowed, 'a', 'b', false), ids)
  for (const blocked of ['pin', 'inside', 'hidden', 'out', 'note', 'missing']) {
    assert.equal(moveInCollection(ids, allowed, blocked, 'b', true), ids)
    assert.equal(moveInCollection(ids, allowed, 'a', blocked, true), ids)
  }
  assert.deepEqual(board, original)
  assert.deepEqual(orderedIds(board, []), ids)
})

test('new uploads keep a compatible filter and reveal mixed and nonvisual additions', () => {
  const video = cards.find((c) => c.kind === 'clip')!
  const still = cards.find((c) => c.kind === 'shot')!
  const sound = cards.find((c) => c.kind === 'audio')!
  assert.equal(revealFilter('table', 'video', [video]), 'video')
  assert.equal(revealFilter('mood', 'video', [video, still]), 'visual')
  assert.equal(revealFilter('mood', 'visual', [video, sound]), 'assets')
  assert.equal(revealFilter('table', 'pdf', [video, sound]), 'assets')
  assert.equal(revealFilter('mood', 'visual', [card()]), 'all')
})
