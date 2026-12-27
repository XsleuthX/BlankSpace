import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, remap } from '../src/model'
import {
  cameraDetails,
  citation,
  clock,
  dimensions,
  evidenceFor,
  evidenceOptions,
  nodeSummary,
  positive,
  progress,
  readingTime,
  readRange,
  scenePlan,
  seconds,
  shotPrompt,
  taskPatch,
  taskRows,
  withMeta,
} from '../src/nodes'
import { exportFirstCut } from '../src/firstcut'

test('Inspector tasks reflect existing Canvas checklist markers and maintain done after edits', () => {
  const c = card({
    kind: 'task',
    body: '[x] 采访\n[ ] Check quote\n[X] 支持材料',
    meta: { assignee: 'Lily', priority: 'High', dueDate: '2027-01-10' },
  })
  const items = taskRows(c)
  assert.deepEqual(
    items.map((r) => r.done),
    [true, false, true],
  )
  assert.deepEqual(progress(c), { total: 3, complete: 2, percent: 67 })
  assert.match(nodeSummary(c), /2\/3 done · High · Lily · Due 2027-01-10/)
  items[1] = { text: 'Check translation', done: true }
  const next = { ...c, ...taskPatch(c, items) }
  assert.equal(next.done, true)
  assert.equal(next.body, '[x] 采访\n[x] Check translation\n[x] 支持材料')
  assert.equal(progress(next).percent, 100)
  assert.deepEqual(taskPatch(c, []), { body: '', done: false })
  assert.match(c.body, /Check quote/)
})

test('Plain legacy task keeps line breaks and styling when edited or toggled', () => {
  const c = card({ kind: 'task', body: 'A long item\ncontinued', done: true, meta: { legacyText: true } })
  const rows = taskRows(c)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].text, c.body)
  assert.deepEqual(taskPatch(c, rows), { body: c.body, done: true })
  assert.deepEqual(taskPatch(c, [{ ...rows[0], done: false }]), { body: c.body, done: false })
  const changed = withMeta(c, { assignee: 'Bian' })
  assert.deepEqual(changed.meta, { legacyText: true, assignee: 'Bian' })
  assert.deepEqual(c.meta, { legacyText: true })
})

test('Accepts exact seconds, subtitle commas, and long recording hours without wrapping', () => {
  for (const [input, expected] of [
    ['1.764', 1.764],
    ['00:10,050', 10.05],
    ['83:30', 5010],
    ['25:02:03.500', 90123.5],
    ['0', 0],
  ] as const) {
    assert.equal(seconds(input), expected)
    assert.equal(seconds(clock(expected)), expected)
  }
  for (const malformed of ['-2', 'a:20', '00:60:00', '00:00:61', '3.0005', '4:', '1:2:3:4', '1.4:20']) {
    assert.equal(seconds(malformed), undefined)
  }
  assert.equal(clock(59.9998), '01:00')
})

test('Range changes validate both points and preserve existing cue metadata', () => {
  const c = card({
    kind: 'quote',
    speaker: '陈',
    start: 3,
    end: 5,
    meta: { duration: 60, cues: [{ text: '字幕' }] },
  })
  assert.equal(typeof readRange('1', '1'), 'string')
  assert.equal(typeof readRange('0', ''), 'string')
  assert.equal(typeof readRange('0', '61', 60), 'string')
  assert.deepEqual(readRange('', ''), { start: undefined, end: undefined })
  const edit = readRange('00:02.5', '00:04.8', 60)
  assert.ok(typeof edit !== 'string')
  assert.deepEqual(edit, { start: 2.5, end: 4.8 })
  assert.match(nodeSummary({ ...c, ...edit }), /陈 · 00:02.500–00:04.800/)
  assert.equal(c.start, 3)
  assert.deepEqual(c.meta?.cues, [{ text: '字幕' }])
})

test('Estimates mixed-language narration using independent word and Han character rates', () => {
  assert.deepEqual(readingTime('“One two three four five.” 四个汉字！'), { words: 5, han: 4, seconds: 3 })
  assert.deepEqual(readingTime('你好World, today’s news'), { words: 3, han: 2, seconds: 2 })
  assert.equal(readingTime('').seconds, 0)
  assert.match(nodeSummary(card({ kind: 'story', body: '你好', speaker: 'Host' })), /00:01 read · Host/)
})

test('Citations contain source details, preserve Unicode and omit invalid links', () => {
  const source = card({
    kind: 'reference',
    title: '夜班',
    url: 'https://example.org/article',
    meta: {
      creator: 'A. Chen',
      publication: 'News',
      publishedOn: '2026-12-01',
      accessedOn: '2026-12-05',
      page: 7,
    },
  })
  assert.equal(
    citation(source),
    'A. Chen, “夜班”, News, 2026-12-01, p. 7, https://example.org/article, accessed 2026-12-05',
  )
  assert.doesNotMatch(citation({ ...source, url: 'javascript:alert(1)' }), /javascript/i)
  assert.doesNotMatch(citation({ ...source, url: 'https://user:pass@example.org/' }), /pass/)
  assert.equal(citation(card({ kind: 'pdf' })), '')
})

test('Evidence is derived from board edges in both directions and survives remapping without changing the verdict', () => {
  const claim = card({ kind: 'claim', title: 'Claim' })
  const a = card({ kind: 'source', title: 'Interview' }),
    b = card({ kind: 'quote', speaker: 'Lee', translation: '记录' })
  const board = {
    ...fresh(),
    cards: [claim, a, b],
    edges: [
      { id: 'yes', from: a.id, to: claim.id, label: 'Supports' },
      { id: 'no', from: claim.id, to: b.id, label: 'Contradicts' },
      { id: 'other', from: b.id, to: claim.id, label: 'Reference' },
      { id: 'missing', from: 'missing', to: claim.id, label: 'Supports' },
    ],
  }
  const result = evidenceFor(board, claim.id)
  assert.deepEqual(
    result.map((r) => r.supports),
    [true, false],
  )
  assert.equal(nodeSummary(claim), 'Unchecked')
  const copy = { ...fresh(), ...remap(board.cards, board.edges) }
  assert.equal(evidenceFor(copy, copy.cards[0].id).length, 2)
  assert.deepEqual(evidenceOptions(board.cards, new Set([claim.id]), '记录'), [b])
  assert.deepEqual(evidenceOptions(board.cards, new Set([claim.id, a.id]), 'interview'), [])
})

test('Scene totals use board order and the same default duration as First Cut', () => {
  const scene = card({ kind: 'scene', title: 'Opening', meta: { duration: 12 } })
  const shot = card({
    kind: 'shot',
    parentId: scene.id,
    body: 'Track the bike',
    meta: {
      duration: 3.5,
      width: 1080,
      height: 1920,
      shotSize: 'Wide',
      cameraAngle: 'Eye level',
      cameraMove: 'Pan',
      lens: '35 mm',
    },
  })
  const fallback = card({ kind: 'shot', parentId: scene.id })
  const board = {
    ...fresh(),
    cards: [scene, shot, card({ kind: 'shot' }), fallback, card({ kind: 'story', parentId: scene.id })],
  }
  const plan = scenePlan(board, scene)
  assert.deepEqual(plan.shots, [shot, fallback])
  assert.equal(plan.total, 8.5)
  assert.equal(plan.fallback, 1)
  assert.equal(dimensions(shot), '1080 × 1920')
  assert.equal(cameraDetails(shot), 'Wide, Eye level, Pan, 35 mm')
  const body = shotPrompt(shot)
  assert.equal(shotPrompt({ ...shot, body }), body)
  const exported = exportFirstCut([scene, { ...shot, body }, fallback], 'Test')
  assert.equal(exported.shots[0].prompt, body)
  assert.equal(exported.shots[0].w, 1080)
  assert.equal(exported.shots[0].h, 1920)
  assert.equal(
    exported.shots.reduce((v, s) => v + s.video.duration, 0),
    plan.total,
  )
  assert.equal(shot.body, 'Track the bike')
})

test('Summaries disclose editorial fields and ignore unrecognised nested metadata', () => {
  const media = card({
    kind: 'video',
    meta: {
      credit: 'A. Lee',
      rights: 'Restricted',
      duration: 20,
      frameRate: 25,
      private: { secret: 'hidden' },
    },
  })
  assert.match(nodeSummary(media), /20 s · A. Lee · Restricted · 25 fps/)
  assert.doesNotMatch(nodeSummary(media), /hidden|secret/)
  assert.equal(positive({ ...media, meta: { duration: -1 } }, 'duration'), undefined)
  assert.equal(
    nodeSummary(
      card({ kind: 'question', meta: { answer: 'Train departs at midnight', questionStatus: 'Answered' } }),
    ),
    'Answered · Train departs at midnight',
  )
})
