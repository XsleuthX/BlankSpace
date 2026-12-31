import test from 'node:test'
import assert from 'node:assert/strict'
import { applySelection, decode, linked, requestFor, review, matches, type Request } from '../src/bridge'
import { card, fresh } from '../src/model'
import { timelineOf } from '../src/timeline'
import { advance } from '../src/workflow'
import { parse } from '../src/schema'
const q: Request = { mode: 'read' }
const l = { id: 'c1', text: '末班车。', speaker: 'Ming', start: 4.05, end: 7.4 }
const s = decode(
  {
    project: 'p',
    title: 'Interview',
    asset: 'a1',
    label: 'Recording',
    track: 'A',
    revision: 5,
    lines: [l],
  },
  q,
)
const apply = () => applySelection(fresh(), s, q, ['c1'], true)
const changed = { ...s, revision: 6, lines: [{ ...l, text: '更正。', start: 3 }] }
test('allowlist strips media, tokens, extra fields and rejects corrupt payloads', () => {
  const raw = { ...s, secret: 'never', media: 'never', lines: [{ ...l, key: 'never' }] }
  assert.deepEqual(decode(raw, q), s)
  for (const x of [
    { lines: [l, l] },
    { lines: [] },
    { lines: [{ ...l, start: NaN }] },
    { track: 'C' },
    { project: 'https://example.org' },
    { lines: [{ ...l, end: -1 }] },
    { revision: -1 },
  ])
    assert.throws(() => decode({ ...s, ...x }, q))
})
test('handshake requires exact window, origin, nonce, action and version', () => {
  const popup = {} as Window,
    origin = 'https://example.org',
    data = { version: 'bs-reader/1', action: 'ready', nonce: 'ok' }
  const event = { origin, source: popup, data } as MessageEvent
  assert.ok(matches(event, origin, popup, 'ok'))
  for (const x of [
    { origin: origin + '.invalid' },
    { source: {} },
    { data: { ...data, nonce: 'other' } },
    { data: { ...data, action: 'start' } },
  ])
    assert.ok(!matches({ ...event, ...x } as MessageEvent, origin, popup, 'ok'))
})
test('timeline holds original source links, repeated reads reuse quotes and other tracks remain distinct', () => {
  const { next, quotes } = apply()
  const marker = timelineOf(next.cards[0]).events[0]
  assert.deepEqual(marker.cardIds, [quotes[0].id])
  assert.equal(marker.when, '4.050')
  assert.equal(applySelection(next, s, q, ['c1'], false).next.cards.length, 2)
  for (const x of [{ track: 'B' as const }, { asset: 'a2' }, { project: 'other' }])
    assert.equal(review(next, { ...s, ...x }, q)[0].state, 'New')
  assert.deepEqual(
    linked(parse(JSON.parse(JSON.stringify(next)), 'test').cards.find((c) => c.kind === 'quote')!),
    linked(quotes[0]),
  )
})
test('refresh preserves editorial state, detects deleted cues and rejects a switched project', () => {
  const {
    next,
    quotes: [c],
  } = apply()
  c.x = 42
  c.title = 'Local label'
  c.meta!.notes = 'mine'
  const req = requestFor(next, c, 'refresh')
  const out = applySelection(next, changed, req, ['c1'], false).quotes[0]
  assert.equal(out.id, c.id)
  assert.equal(out.x, 42)
  assert.equal(out.title, c.title)
  assert.equal(out.meta?.notes, 'mine')
  assert.equal(out.body, '更正。')
  assert.equal(out.start, 3)
  assert.equal(review(next, decode({ ...s, lines: [] }, req), req)[0].state, 'Missing in source')
  assert.throws(() => decode({ ...s, asset: 'wrong' }, req))
  assert.throws(() => decode({ ...s, lines: [{ ...l, id: 'other' }] }, req))
})
test('locally edited, duplicate and group-locked excerpts cannot be silently replaced', () => {
  const {
    next,
    quotes: [c],
  } = apply()
  const req = requestFor(next, c, 'refresh')
  for (const x of [{ body: 'local' }, { speaker: 'other' }, { end: 10 }, { locked: true }]) {
    assert.throws(() =>
      applySelection({ ...next, cards: [{ ...c, ...x }] }, changed, req, ['c1'], false),
    )
  }
  const group = card({ kind: 'group', locked: true, meta: { frame: true } })
  assert.throws(() =>
    applySelection(
      { ...next, cards: [group, { ...c, groupId: group.id }] },
      changed,
      req,
      ['c1'],
      false,
    ),
  )
  assert.throws(() =>
    applySelection({ ...next, cards: [c, { ...c, id: 'copy' }] }, changed, req, ['c1'], false),
  )
})
test('workflow input uses only the chosen source, also when the card already exists', () => {
  const { next, quotes } = apply()
  next.flow = {
    prompt: 'transcriber',
    provider: 'local',
    plan: { title: 'test', view: 'table', filters: ['quote'], outputs: [], notes: [] },
    step: 0,
    input: 'transcriber',
    inputIds: [],
    ids: [],
    log: [],
  }
  const batch = applySelection(next, s, q, ['c1'], false)
  const out = advance(batch.next, batch.quotes)
  assert.equal(out.flow?.step, 1)
  assert.deepEqual(out.flow?.ids, [quotes[0].id])
})
test('only untouched timeline fields follow corrections and older shared revisions are blocked', () => {
  const {
    next,
    quotes: [c],
  } = apply()
  const req = requestFor(next, c, 'refresh')
  const run = () => timelineOf(applySelection(next, changed, req, ['c1'], false).next.cards[0]).events[0]
  assert.equal(run().detail, '更正。')
  assert.equal(run().when, '3.000')
  const event = (next.cards[0].meta!.events as any[])[0]
  event.detail = 'my edit'
  event.when = '9.200'
  assert.equal(run().detail, 'my edit')
  assert.equal(run().when, '9.200')
  assert.equal(review(next, { ...changed, revision: 4 }, req)[0].state, 'Older revision')
})
