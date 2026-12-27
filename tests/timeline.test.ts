import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, isAxis } from '../src/model.ts'
import {
  addEvent,
  addTimedCards,
  timedBatchSize,
  timedSelection,
  sourceTimecode,
  atFraction,
  chronological,
  displayAt,
  moveEvent,
  spacingOf,
  setSpacing,
  quickEvent,
  trackFraction,
  localTrackX,
  orderEvents,
  position,
  switchMode,
  timelineDefaults,
  timelineOf,
  timelinePatch,
  timelineScale,
  timelineSummary,
  type Mode,
} from '../src/timeline.ts'

const make = (mode: Mode, ...dates: string[]) =>
  timelineOf(
    card({
      kind: 'timeline',
      meta: {
        timelineMode: mode,
        events: dates.map((when, i) => ({ id: 'e' + i, title: 'Event ' + i, when, cardIds: ['source'] })),
      },
    }),
  )

test('Historical years preserve BCE and early CE dates without a year zero or timezone shift', () => {
  assert.equal(position('1 CE', 'history')! - position('1 BCE', 'history')!, 366)
  assert.equal(position('44 BCE', 'history'), position('-44', 'history'))
  assert.ok(position('224 BC', 'history')! < position('11 BCE', 'history')!)
  assert.equal(displayAt(position('50', 'history')!, 'history', 25, '50'), '50')
  assert.equal(displayAt(position('44 BCE', 'history')!, 'history', 25, '44 BCE'), '44 BCE')
  assert.equal(displayAt(position('0002-07-12 BCE', 'history')!, 'history'), '0002-07-12 BCE')
  assert.equal(displayAt(position('2024-02', 'history')!, 'history', 25, '2024-02'), '2024-02')
  for (const value of ['0', '0 BCE', '-44 BCE', '2025-00', '10000', '3.5', ''])
    assert.equal(position(value, 'history'), null)
})
test('Project dates reject rollover, partial and invalid dates and handle leap years', () => {
  for (const value of [
    '2025',
    '2024-04',
    '2024-04-31',
    '2025-02-29',
    '0000-01-01',
    '2024-13-20',
    '1900-02-29',
  ])
    assert.equal(position(value, 'project'), null)
  for (const value of ['2024-02-29', '1965-08-09', '2000-02-29', '0001-01-01'])
    assert.equal(displayAt(position(value, 'project')!, 'project'), value)
})
test('Media seconds, fractional clocks, frame rates and durations over 24 hours round-trip', () => {
  assert.equal(position('01:20.500', 'media'), 80.5)
  assert.equal(position('00:00:00:12', 'media', 24), 0.5)
  assert.equal(position('01:00:00:24', 'media', 25), 3600.96)
  assert.equal(position('0', 'media'), 0)
  assert.equal(displayAt(60 * 60 * 29 + 2.4, 'media', 25), '29:00:02:10')
  assert.equal(displayAt(59.9999, 'media', 30), '00:01:00:00')
  for (const value of ['1:60', '01:60:10', '-5', '00:00:00:25', '00:10:00;02', 'NaN'])
    assert.equal(position(value, 'media', 25), null)
})
test('Switches retain mode-specific values, colours, details and linked sources', () => {
  const a = make('history', '1942', '1965')
  a.events[0].detail = 'Archival recording'
  const b = switchMode(a, 'media')
  assert.equal(b.events[0].when, '')
  b.events[0].when = '00:21'
  const c = switchMode(b, 'history')
  assert.equal(c.events[0].when, '1942')
  assert.equal(c.events[0].detail, 'Archival recording')
  assert.equal(c.events[0].color, a.events[0].color)
  assert.deepEqual(c.events[0].cardIds, ['source'])
  assert.equal(switchMode(c, 'media').events[0].when, '00:21')
  assert.equal(switchMode(make('project', '2027-01-01'), 'history').events[0].when, '2027-01-01')
})
test('Chronology is stable for tied dates, leaves invalid dates at the end and keeps the original order intact', () => {
  const t = make('history', '1990', '', '44 BCE', '1990', 'not a year', '1900')
  assert.deepEqual(
    chronological(t).map((e) => e.id),
    ['e2', 'e5', 'e0', 'e3', 'e1', 'e4'],
  )
  assert.equal(t.events[0].when, '1990')
  const moved = moveEvent(t, 'e0', 1)
  assert.equal(moved.events.at(-1)?.id, 'e0')
  assert.equal(moved.events.at(-1)?.when, '1990')
  assert.equal(moveEvent(t, 'missing', 0.5), t)
  const inserted = addEvent(t, 0)
  assert.equal(inserted.timeline.events[0].id, inserted.event.id)
  assert.equal(t.events.length, 6)
})
test('Explicit retiming uses proportional positions and snaps moved or inserted events to frames', () => {
  const t = { ...make('media', '0', '10', '30'), proportional: true, retime: true }
  const axis = timelineScale(t)
  const [a, b, c] = axis.points.map((p) => p.fraction)
  assert.ok(Math.abs((c - b) / (b - a) - 2) < 1e-9)
  assert.equal(atFraction(t, b), '00:00:10:00')
  const moved = moveEvent(t, 'e1', (a + c) / 2)
  assert.equal(moved.events[1].when, '00:00:15:00')
  assert.equal(t.events[1].when, '10')
  const added = addEvent(t, (a + c) / 2)
  assert.equal(added.event.when, '00:00:15:00')
  assert.deepEqual(moved.events[1].cardIds, ['source'])
  const blank = timelineScale({ ...make('media', '', ''), proportional: true })
  assert.ok(blank.points.every((p) => Number.isFinite(p.fraction)))
  const partial = timelineScale({ ...make('history', '1900', '', '2000'), proportional: true })
  assert.ok(partial.points[1].fraction < partial.split && partial.points[2].fraction > partial.split)
})
test('Upgrading older vertical timelines preserves marker order, links and original metadata', () => {
  const group = card({ id: 'g', kind: 'group', title: 'Field notes' })
  const axis = card({
    kind: 'timeline',
    w: 4,
    h: 760,
    color: '#2357ee',
    meta: {
      direction: 'v',
      strokeWidth: 4,
      timestamps: [
        { id: 'later', y: 300 },
        { id: 'first', y: 40, linkedGroupId: 'g' },
      ],
    },
  })
  const t = timelineOf(axis, [group])
  assert.equal(t.events[0].id, 'first')
  assert.equal(t.events[0].title, group.title)
  assert.equal(t.events[0].when, '')
  assert.deepEqual(t.events[0].cardIds, ['g'])
  const upgraded = { ...axis, ...timelinePatch(axis, t) }
  assert.ok(!isAxis(upgraded))
  assert.equal(upgraded.meta?.strokeWidth, 4)
  assert.equal(timelineOf(upgraded).events[0].color, '#2357ee')
  assert.ok(upgraded.h > 180 && upgraded.w >= 600)
  assert.ok(isAxis(axis))
})
test('Default timelines are independent, serializable and searchable with event details', () => {
  const a = card(timelineDefaults()),
    b = card(timelineDefaults())
  const t = timelineOf(a)
  assert.equal(t.mode, 'project')
  assert.equal(t.events.length, 3)
  assert.notEqual(t.events[0].id, timelineOf(b).events[0].id)
  t.events[0].detail = '访问导演'
  const board = { ...fresh(), cards: [{ ...a, ...timelinePatch(a, t) }] }
  const restored = JSON.parse(JSON.stringify(board)).cards[0]
  assert.match(timelineSummary(restored), /访问导演/)
  assert.equal(timelineSummary(card()), '')
  assert.deepEqual(timelineOf(restored).events, t.events)
})
test('Malformed imported events receive safe, distinct keys and clean link lists', () => {
  const t = timelineOf(
    card({
      id: 'self',
      meta: {
        events: [
          null,
          { id: 'e', color: 'invalid', cardIds: ['self', 'n', 'n', {}, null] },
          { id: 'e', title: 20 },
        ],
        fps: 0,
      },
    }),
  )
  assert.equal(t.fps, 25)
  assert.equal(new Set(t.events.map((e) => e.id)).size, 3)
  assert.deepEqual(t.events[1].cardIds, ['n'])
  assert.match(t.events[1].color, /^#[a-f0-9]{6}$/)
})

test('Timed card import replaces untouched examples and creates linked source markers in time order', () => {
  const t = timelineOf(card(timelineDefaults()))
  const cards = [
    card({
      id: 'later',
      kind: 'quote',
      start: 14.4,
      speaker: '店主',
      body: '末班车一走',
      translation: 'After the last train',
    }),
    card({ id: 'first', kind: 'clip', title: 'First frame', start: 0 }),
    card({ id: 'other', kind: 'note', start: 3 }),
    card({ kind: 'quote', start: NaN }),
    card({ kind: 'clip', start: -1 }),
    card({ kind: 'clip' }),
    card({ kind: 'quote', start: Infinity }),
  ]
  const plan = timedSelection(t, cards)
  assert.equal(plan.replace, true)
  assert.equal(plan.total, 2)
  assert.deepEqual(
    plan.batch.map((c) => c.id),
    ['first', 'later'],
  )
  const imported = addTimedCards(t, cards)
  assert.equal(imported.timeline.mode, 'media')
  assert.equal(imported.timeline.events.length, 2)
  assert.deepEqual(
    imported.added.map((e) => e.when),
    ['00:00:00:00', '00:00:14:10'],
  )
  assert.deepEqual(
    imported.added.map((e) => e.cardIds),
    [['first'], ['later']],
  )
  assert.equal(imported.added[1].title, '店主')
  assert.match(imported.added[1].detail, /末班车一走/)
  assert.match(imported.added[1].detail, /After the last train/)
  assert.equal(t.events.length, 3)
  assert.equal(t.mode, 'project')
  assert.equal(sourceTimecode(cards[0], 30), '00:00:14:12')
  assert.equal(sourceTimecode(cards[3], 30), '')
})

test('Timed append preserves authored dates, custom colours and links, including when switching modes', () => {
  const a = timelineOf(card(timelineDefaults()))
  const inputs = [card({ kind: 'quote', id: 'source', start: 0 })]
  assert.ok(timedSelection(switchMode(a, 'media'), inputs).replace)
  for (const patch of [
    { title: 'Custom' },
    { detail: 'With notes' },
    { color: '#123456' },
    { url: 'https://example.org/' },
    { when: '1000-01-01' },
    { cardIds: ['elsewhere'] },
  ]) {
    const t = structuredClone(a)
    Object.assign(t.events[1], patch)
    assert.equal(timedSelection(t, inputs).replace, false)
    const moved = addTimedCards(t, inputs).timeline
    const restored = switchMode(moved, 'project')
    assert.equal(restored.events.length, 4)
    assert.deepEqual(
      restored.events.slice(0, 3).map((m) => m.when),
      t.events.map((m) => m.when),
    )
    assert.equal(restored.events[1].title, t.events[1].title)
    assert.deepEqual(restored.events[1].cardIds, t.events[1].cardIds)
  }
  assert.equal(addTimedCards(a, []).timeline, a)
})

test('One-click append skips previous source links, including hand-linked cards, without losing simultaneous starts', () => {
  const base = make('media', '00:14')
  const sameTime = ['source', 'a', 'b', 'a'].map((id) => card({ kind: 'clip', start: 14, id }))
  const { timeline, added } = addTimedCards(base, sameTime)
  assert.deepEqual(
    added.map((e) => e.cardIds),
    [['a'], ['b']],
  )
  assert.equal(timeline.events[0], base.events[0])
  assert.equal(timedSelection(timeline, sameTime).available, 0)
  assert.equal(addTimedCards(timeline, sameTime).timeline, timeline)
})

test('Large transcripts import in bounded, repeatable batches without mutating board order', () => {
  const cards = Array.from({ length: timedBatchSize * 2 + 1 }, (_, i) =>
    card({ id: 'q' + i, kind: 'quote', start: 100 - i }),
  )
  const initial = make('media')
  const a = addTimedCards(initial, cards)
  assert.equal(a.added.length, timedBatchSize)
  assert.equal(timedSelection(a.timeline, cards).available, timedBatchSize + 1)
  const b = addTimedCards(a.timeline, cards)
  const c = addTimedCards(b.timeline, cards)
  assert.equal(c.added.length, 1)
  assert.deepEqual(
    c.timeline.events.flatMap((e) => e.cardIds),
    cards.map((c) => c.id).reverse(),
  )
  assert.equal(cards[0].id, 'q0')
})

import { changeRate } from '../src/timeline'
test('Switching frame rate keeps real times and raw seconds, leaving invalid drafts intact', () => {
  const t = make('media', '00:00:14:10', '00:01:00:24', '0.263', 'abc')
  const r = changeRate({ ...t, fps: 25 }, 50)
  assert.deepEqual(
    r.events.map((e) => e.when),
    ['00:00:14:20', '00:01:00:48', '0.263', 'abc'],
  )
  assert.equal(changeRate(r, 25).events[0].when, '00:00:14:10')
  assert.equal(changeRate(r, 23.976), r)
})

const locations = (t: ReturnType<typeof timelineOf>) =>
  Object.fromEntries(timelineScale(t).points.map(({ event, fraction }) => [event.id, fraction]))
test('Dragging the same event by tiny fractions keeps continuous positions in fresh and existing layouts', () => {
  const freshTimeline = timelineOf(card(timelineDefaults()))
  const fixture = make('media', '00:00:00:00', '00:00:14:10', '00:00:27:00')
  assert.equal(spacingOf(freshTimeline), 'free')
  for (const t of [freshTimeline, setSpacing(fixture, 'equal'), setSpacing(fixture, 'proportional')]) {
    const original = structuredClone(t)
    const [a, b, c] = t.events
    const before = locations(t)
    let moved = t
    for (const x of [0.234567, 0.234569, 0.04, 0, 0.975, 1, 0.534]) {
      moved = moveEvent(moved, b.id, x)
      assert.equal(spacingOf(moved), 'free')
      assert.deepEqual(locations(moved), { [a.id]: before[a.id], [b.id]: x, [c.id]: before[c.id] })
      assert.equal(moved.events.find((e) => e.id === b.id)!.when, b.when)
      assert.deepEqual(moved.events.find((e) => e.id === b.id)!.cardIds, b.cardIds)
    }
    assert.deepEqual(original, t)
  }
})
test('Crossings, touching endpoints, and tied positions preserve all IDs, raw times and source notes', () => {
  const t = make('history', '44 BCE', '0047', '2008')
  t.events[0].detail = 'Original notes'
  const moved = moveEvent(moveEvent(t, 'e0', 1.25), 'e1', -200)
  assert.deepEqual(
    moved.events.map((e) => e.id),
    ['e1', 'e2', 'e0'],
  )
  assert.deepEqual(
    moved.events.map((e) => e.when),
    ['0047', '2008', '44 BCE'],
  )
  assert.equal(moved.events.at(-1)?.detail, 'Original notes')
  assert.equal(locations(moved).e0, 1)
  assert.equal(locations(moved).e1, 0)
  const tied = moveEvent(moved, 'e2', 1)
  assert.equal(locations(tied).e0, locations(tied).e2)
  assert.equal(tied.events.length, 3)
  assert.equal(moveEvent(tied, 'e1', NaN), tied)
})
test('Manual positions survive JSON save/reload, resizing and editing a timestamp without losing the undo snapshot', () => {
  const original = card(timelineDefaults())
  const t = timelineOf(original)
  const before = locations(t)
  const event = t.events[1]
  const moved = moveEvent(t, event.id, 0.692337)
  const saved = { ...original, ...timelinePatch(original, moved), w: 1200 }
  const restored = timelineOf(JSON.parse(JSON.stringify(saved)))
  assert.equal(saved.meta?.spacing, 'free')
  assert.equal(locations(restored)[event.id], 0.692337)
  restored.events[1].when = '1965-08-09'
  assert.deepEqual(locations(restored), locations(moved))
  assert.deepEqual(locations(timelineOf(original)), before)
  assert.equal(timedSelection(restored, [card({ kind: 'quote', start: 0 })]).replace, false)
})
test('Adding a blank marker at a click, appending, removing, or changing mode leaves hand-placed neighbors fixed', () => {
  const t = moveEvent(make('project', '2026-01-01', '2027-01-01'), 'e0', 0.103)
  const { timeline, event } = quickEvent(t, 0.6912)
  assert.equal(event.when, '')
  assert.equal(event.title, '')
  assert.equal(locations(timeline)[event.id], 0.6912)
  const next = quickEvent(timeline).timeline
  const appended = addTimedCards(next, [card({ id: 'clip', kind: 'clip', start: 0 })]).timeline
  for (const [id, offset] of Object.entries(locations(timeline)))
    assert.equal(locations(appended)[id], offset)
  const removed = { ...appended, events: appended.events.filter((e) => e.id !== event.id) }
  assert.equal(locations(removed).e0, 0.103)
  assert.equal(switchMode(removed, 'project').events.find((e) => e.id === 'e0')?.when, '2026-01-01')
})
test('Zoom and scrolled rail geometry retain pointer grab offset for off-centre label drags', () => {
  const width = 804
  for (const zoom of [0.2, 0.75, 1, 2.5]) {
    const rect = { width: width * zoom, left: -112.5 }
    const original = 24 + 0.314 * (width - 48)
    const grab = localTrackX(rect.left + (original - 33) * zoom, rect, width) - original
    const x = localTrackX(rect.left + (original - 33 + 70) * zoom, rect, width)
    assert.ok(Math.abs(trackFraction(x, width, grab) - (0.314 + 70 / (width - 48))) < 1e-10)
    const moved = { ...rect, left: rect.left - 50 * zoom }
    const at = localTrackX(rect.left + (original - 33 + 70) * zoom, moved, width)
    assert.ok(Math.abs(trackFraction(at, width, grab) - (0.314 + 120 / (width - 48))) < 1e-10)
  }
})
test('Retiming must be deliberate. An endpoint retime holds the original scale for all other events', () => {
  const t = setSpacing(make('media', '0', '10', '30'), 'proportional')
  const before = locations(t)
  const ordinary = moveEvent(t, 'e2', 0.51)
  assert.equal(ordinary.events.find((e) => e.id === 'e2')!.when, '30')
  const adjusted = moveEvent({ ...t, retime: true }, 'e2', 0.51)
  assert.notEqual(adjusted.events[2].when, '30')
  assert.equal(locations(adjusted).e1, before.e1)
  assert.ok(Math.abs(locations(adjusted).e2 - 0.51) < 0.001)
  const even = setSpacing(ordinary, 'equal')
  assert.deepEqual(
    timelineScale(even).points.map((p) => p.fraction),
    [1 / 6, 0.5, 5 / 6],
  )
  assert.deepEqual(locations(setSpacing(t, 'free')), before)
  const sorted = orderEvents(ordinary, [...ordinary.events].reverse())
  assert.deepEqual(Object.values(locations(sorted)), Object.values(locations(ordinary)))
  assert.equal(switchMode(adjusted, 'history').retime, false)
})

test('Label lanes follow their own marker across neighbors and reload without changing adjacent lanes', () => {
  const c = card(timelineDefaults())
  const t = timelineOf(c)
  const first = moveEvent(t, t.events[0].id, 0.7)
  const saved = JSON.parse(JSON.stringify({ ...c, ...timelinePatch(c, first) }))
  const second = moveEvent(timelineOf(saved), t.events[1].id, 1)
  for (const [i, e] of t.events.entries()) {
    assert.equal(second.events.find((x) => x.id === e.id)?.lane, i % 2 === 0 ? 'above' : 'below')
  }
  assert.deepEqual(
    second.events.map((e) => e.offset),
    [0.7, 5 / 6, 1],
  )
  const reset = setSpacing(second, 'equal')
  assert.ok(reset.events.every((e) => e.offset == null && !e.lane))
})

test('Older proportional demo and malformed offsets read safely without enabling automatic retiming', () => {
  const input = card({
    kind: 'timeline',
    meta: {
      timelineMode: 'media',
      spacing: 'proportional',
      fps: 25,
      events: [
        { id: 'train', when: '00:00:00:00', offset: '50%' },
        { id: 'quote', when: '00:00:14:10', offset: NaN },
        { id: 'shop', when: '00:00:27:00', offset: Infinity },
      ],
    },
  })
  const t = timelineOf(input)
  assert.equal(t.retime, false)
  assert.ok(t.events.every((e) => e.offset == null))
  const { timeline, event } = quickEvent(t, 0.1375)
  assert.equal(event.when, '')
  assert.equal(locations(timeline)[event.id], 0.1375)
  for (const [id, off] of Object.entries(locations(t))) assert.equal(locations(timeline)[id], off)
  const drag = moveEvent(timeline, 'quote', 0.00004)
  assert.equal(drag.events.find((e) => e.id === 'quote')?.when, '00:00:14:10')
  assert.equal(locations(drag).quote, 0.00004)
})
