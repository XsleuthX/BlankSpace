import test from 'node:test'
import assert from 'node:assert/strict'
import { claimsFor, assess, checkedFrame, extractFrames } from '../src/editorial'
import { coverage, recordKey, resource } from '../src/researchSources'
import { investigate } from '../src/researchAgent'
import { researchPlan } from '../src/researchBoard'

const link = (url: string) => ({ url, title: 'Example' })
const pdf = link('https://www.police.gov.sg/Docs/Brief.pdf#page=3')
const alt = link('https://www.police.gov.sg/docs/brief.pdf?utm_source=test#page=8')
const other = link('https://example.org/article')
test('count distinct documents without losing page targets or video offsets', () => {
  assert.equal(coverage([pdf, alt]).PDF, 1)
  assert.equal(resource(alt)?.page, 8)
  assert.notEqual(resource(pdf)?.key, resource(alt)?.key)
  assert.equal(
    coverage([link('https://youtu.be/12345678901?t=20'), link('https://youtu.be/12345678901')]).YouTube,
    1,
  )
  const court = link('https://www.elitigation.sg/gd/gd/sample/pdf#page=1')
  assert.equal(resource(court)?.format, 'PDF')
  assert.equal(recordKey(court), recordKey(link('https://www.elitigation.sg/gd/s/sample')))
  assert.equal(coverage([link('https://example.org/A.pdf'), link('https://example.org/a.pdf')]).PDF, 2)
})
const answer =
  '# Title\n## 00:00–00:30 Opening\n### Presenter\nThere were 10 then 25. How did this happen? [W1]\n### Evidence\nSome disputed the result. [W2]\n### Picture\nFilm a desk. [W1]\nFRAME | Numbers rose. | BAR | Cases per year | Before=10 | After=25 | [W1]'
test('reviews retain source lineage, missing, conflicting and unsupported claims', () => {
  const items = claimsFor(answer)
  assert.equal(items.length, 3)
  const found = assess(
    items,
    'Q1 | MATCH | Counts 10 and 25 on page 3 [W1]\nQ2 | CUE | Question\nQ3 | MATCH | See the publisher [W1]',
    [pdf, other],
  )
  assert.deepEqual(
    found.map((q) => q.status),
    ['Match', 'Cue', 'Partial'],
  )
  assert.equal(assess(claimsFor(answer), 'Q1 | MATCH | There is no citation', [pdf])[0].status, 'Open')
  assert.equal(assess(claimsFor(answer), 'Q1 | CONFLICT | Wrong date [W1]', [pdf])[0].status, 'Conflict')
  assert.equal(
    assess(claimsFor(answer), 'Q1 | MATCH | Correct in source [W1]\nQ1 | MATCH | New row [W1]', [pdf])[0]
      .status,
    'Open',
  )
  const f = extractFrames(answer)
  assert.equal(f.frames[1].type, 'BAR')
  assert.ok(!f.answer.includes('FRAME'))
  assert.ok(checkedFrame(f.frames[1], found))
  assert.equal(checkedFrame({ ...f.frames[1], values: [23, 25] }, found), undefined)
  assert.equal(checkedFrame(f.frames[1], []), undefined)
  assert.equal(extractFrames(answer.replace('25 |', 'NaN |')).frames[1], undefined)
})
test('editorial changes precede audit, survive preview, and keep non-chart diagrams', async () => {
  const responses = [
    { answer: 'Report [W1]', links: [pdf] },
    { answer: 'Other [W1]', links: [other] },
    { answer: answer.split('FRAME')[0].replaceAll('[W', '[R'), links: [] },
    {
      answer:
        'EDIT | Clearer case resolution.\n' +
        answer
          .replaceAll('[W', '[R')
          .replace('BAR', 'VS')
          .replace('Before=10', 'Earlier')
          .replace('After=25', 'Later')
          .replace('How did', 'When did'),
      links: [],
    },
    {
      answer:
        'Q1 | MATCH | Table 10 and 25 [W1]\nQ2 | CUE | Opening\nQ3 | OPEN | Evidence missing\nQ4 | CUE | Directions\nQ5 | MATCH | Both stages, 10 and 25, page 3 [W1]',
      links: [pdf],
    },
  ]
  const r = await investigate(
    { prompt: 'video', history: [], context: '', research: { web: true, board: true, visuals: [] } },
    [],
    new AbortController().signal,
    () => {},
    async (q) => {
      if (responses.length === 1) assert.match(q.context, /When did/)
      return responses.shift()!
    },
  )
  assert.match(r.answer, /When did/)
  assert.equal(r.agent.requests, 5)
  assert.ok(r.issues.some((s) => s.includes('need review')))
  assert.ok(!r.answer.includes('FRAME'))
  const plan = researchPlan({ ...r, question: 'video', page: 'Page', sources: [], model: 'test' })
  assert.equal(r.agent.frames?.[1].type, 'VS')
  assert.match(plan.agent?.review || '', /^Clearer case resolution\.\s+5\/5/)
  assert.equal(r.agent.frames?.[1].fallback, undefined)
})
