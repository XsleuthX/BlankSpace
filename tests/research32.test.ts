import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../src/reconcile'
import { investigate, initialBudget } from '../src/researchAgent'
import { recordKey } from '../src/researchSources'
import type { Frame } from '../src/editorial'

const links = ['old', 'new', 'unexpected'].map((path) => ({
  url: 'https://example.org/' + path,
  title: path,
}))
const heading = '# Test\n## 00:00–01:00 First\n### Presenter\n'
const frame: Frame = {
  type: 'TIME',
  caption: 'Timeline',
  summary: 'The date matters.',
  labels: ['10 Dec theft', '12 Dec notice'],
  refs: [1],
}
const questionIds = (s: string) => [...s.matchAll(/^Q\d+(?= \|)/gm)].map((m) => m[0])
test('all 139 rows receive checks, including all final graphics and picture cues, with one targeted gap recovery', async () => {
  const text = Array.from({ length: 139 - 2 }, (_, i) => 'Sentence ' + i + '. [W1]').join('\n')
  const calls: string[][] = []
  const result = await reconcile(
    heading + text + '\n### Picture\nFilm a card. [W1]',
    { 1: frame },
    links,
    async (name, _, query) => {
      const ids = questionIds(query)
      calls.push(ids)
      return ids
        .filter((q) => q !== 'Q111' || name.includes('gaps'))
        .map((q) => q + ' | MATCH | Page 9 covers 10 Dec theft and 12 Dec notice. [W1]')
        .join('\n')
    },
    [],
    false,
  )
  assert.deepEqual(
    calls.map((c) => c.length),
    [48, 48, 43, 1],
  )
  assert.equal(calls[0][0], 'Q139')
  assert.equal(
    result.findings.every((q) => q.status === 'Match'),
    true,
  )
  assert.equal(result.frames[1].type, 'TIME')
  assert.match(result.summary, /139\/139/)
})
test('reconciles an incorrect line and timeline through a fresh check without overwriting a repeated line', async () => {
  const text = heading + 'Nothing is known. [W1]\nNothing is known. [W1]'
  const replies = [
    'Q1 | CUE | Dramatic pause\nQ2 | CONFLICT | Now established on page 3 [W2]\nQ3 | CONFLICT | Publication only [W2]',
    'Q2 | The report is out. [W2]\nQ3 | FRAME | Publication followed review. | TIME | Timeline | 9 Dec review | 10 Dec notice | [W2]',
    'Q3 | MATCH | Review 9 Dec and notice 10 Dec [W2]\nQ2 | MATCH | Published on page 3. [W2]',
  ]
  const r = await reconcile(text, { 1: frame }, links, async () => replies.shift()!, [], false)
  assert.equal(r.answer, heading + 'Nothing is known. [W1]\nThe report is out. [W2]')
  assert.equal(r.findings[1].previous?.status, 'Conflict')
  assert.deepEqual(r.frames[1].labels, ['9 Dec review', '10 Dec notice'])
  assert.match(r.summary, /2 edits/)
})
test('unconfirmed edits, unrelated links, stale dates and incomplete chart figures cannot pass', async () => {
  const chart: Frame = {
    type: 'BAR',
    caption: 'Reports',
    labels: ['2025', '2026'],
    values: [821, 405],
    summary: 'Numbers fell.',
    refs: [1],
  }
  const replies = [
    'Q1 | CONFLICT | New result [W2]\nQ2 | CONFLICT | Different result [W2]\nQ3 | MATCH | Reports for 2025, 2026 and 821 [W1]',
    'Q1 | Unrelated. [W3]\nQ2 | Premature. [W2]',
    'Q2 | OPEN | Not supported [W2]',
  ]
  const issues: string[] = []
  const r = await reconcile(
    heading + 'Old result. Wrong number. [W1]',
    { 1: chart },
    links,
    async () => replies.shift()!,
    issues,
    false,
  )
  assert.doesNotMatch(r.answer, /Unrelated|Premature|Wrong number|Old result/)
  assert.match(r.answer, /HOLD.*Q1.*HOLD.*Q2/)
  assert.equal(r.findings[2].status, 'Partial')
  assert.equal(r.frames[1].fallback, true)
  assert.doesNotMatch(JSON.stringify(r.frames[1]), /2025|2026|821|405/)
  assert.ok(issues.some((i) => i.includes('before recording')))
})
test('preserves public budget even if a long draft requires extra batches', async () => {
  const text = heading + 'A fact. [R1]\n'.repeat(380)
  let asked = 0
  const r = await investigate(
    { prompt: 'video', context: '', history: [], research: { board: true, web: true, visuals: [] } },
    [],
    new AbortController().signal,
    () => {},
    async (q) => ({
      links,
      answer: !q.research.web
        ? text
        : q.context.includes('Assigned sources')
          ? questionIds(q.context)
              .map((v) => v + ' | MATCH | Confirmed in report [W1]')
              .join('\n')
          : 'A source [W1]',
    }),
    () => {
      asked++
      return false
    },
  )
  assert.equal(r.agent.requests, initialBudget(0))
  assert.equal(asked, 1)
  assert.equal(r.agent.findings?.length, 380)
  assert.ok(r.issues.some((s) => s.includes('budget')))
})
test('remove tracking noise while keeping distinct resource identifiers', () => {
  const link = (s: string) => recordKey({ url: 'https://example.org/p?' + s, title: 'test' })
  assert.equal(link('trk=123&id=1'), link('id=1'))
  assert.notEqual(link('id=2'), link('id=1'))
})
