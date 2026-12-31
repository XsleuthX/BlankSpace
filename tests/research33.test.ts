import test from 'node:test'
import assert from 'node:assert/strict'
import { pace, timing } from '../src/production'
import { reconcile } from '../src/reconcile'
import { recordKey } from '../src/researchSources'
import { investigate } from '../src/researchAgent'
import { researchPlan } from '../src/researchBoard'
import { saveRevision } from '../src/revisions'
import type { Exchange } from '../src/conversation'

const heading = '# Day one\n## 00:00–01:00 Choice\n### Presenter\n'
const links = () =>
  ['old', 'document.pdf', 'next'].map((title) => ({ title, url: 'https://example.org/' + title }))
const input = {
  prompt: 'One minute video',
  context: '',
  history: [],
  research: { web: true, board: true, visuals: [] },
}
const start = () => new AbortController().signal
test('timing reserves real interview, demonstration and reaction time and ignores citations', () => {
  const p = pace(heading + 'Hello. [W2]\n### Picture\nExpert interview and demonstration.')[1]
  assert.deepEqual([p.voice, p.answer, p.demo, p.pause, p.words], [35, 12, 10, 3, 1])
  assert.equal(timing('word '.repeat(90), p).over, 10)
  assert.equal(timing('好'.repeat(148), p).over, 2)
})
test('only clean production cues bypass web audit and every factual sentence remains', async () => {
  const r = await reconcile(
    heading +
      'Pause.\n### Picture\n00:32–00:39 Show a fictional receipt.\nShow a fictional receipt with 50% growth.\nCut to black. [W1]\n### Presenter\nProtect your account. [W1]',
    {},
    links(),
    async (_, __, ctx) => {
      assert.doesNotMatch(ctx, /Q[12] \|/)
      assert.match(ctx, /50% growth/)
      assert.match(ctx, /Protect your account/)
      assert.match(ctx, /Cut to black/)
      return 'Q3 | OPEN | No evidence\nQ4 | CUE | Camera only\nQ5 | MATCH | Original guidance [W1]'
    },
    [],
    false,
  )
  assert.deepEqual(
    r.findings.map((q) => q.status),
    ['Cue', 'Cue', 'Open', 'Cue', 'Match'],
  )
  assert.equal(r.findings.filter((q) => q.local).length, 2)
})
for (const page of [8, 9])
  test('page-specific citation repair with second check on page ' + page, async () => {
    const l = links()
    const result = await reconcile(
      heading + 'Sales fell. [W1]',
      {},
      l,
      async (name, _, ctx) => {
        if (name.startsWith('Check')) return 'Q1 | RELINK | PDF p. 8 confirms the fall [W2]'
        assert.match(name, /Recheck/)
        assert.match(ctx, /document.pdf#page=8/)
        return 'Q1 | MATCH | PDF p. ' + page + ' records the fall [W2]'
      },
      [],
      false,
    )
    assert.equal(result.answer, heading + 'Sales fell. ' + (page === 8 ? '[W4]' : '[W1]'))
    assert.equal(result.findings[0].status, page === 8 ? 'Match' : 'Partial')
    if (page === 8) assert.deepEqual(result.findings[0].previous?.refs, [1])
  })
test('parallel audit is bounded and each assigned row is assessed once', async () => {
  let active = 0,
    peak = 0,
    total = 0
  const r = await reconcile(
    heading + 'Facts. [W1]\n'.repeat(186),
    {},
    links(),
    async (_, __, ctx) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 8))
      active--
      const ids = ctx.match(/^Q\d+/gm)!
      total += ids.length
      return ids.map((id) => id + ' | MATCH | Official record [W1]').join('\n')
    },
    [],
    false,
  )
  assert.equal(peak, 3)
  assert.equal(total, 186)
  assert.equal(r.findings.filter((q) => q.status === 'Match').length, 186)
})
test('follow-up uses selected draft and retained sources, stores only on approval, preserves the original', async () => {
  const base = await investigate(
    input,
    [],
    start(),
    () => {},
    async (q) => ({
      links: links(),
      answer: q.research.web ? 'Q1 | MATCH | Old case documented [W1]' : heading + 'Old case. [R1]',
    }),
  )
  const old: Exchange = { ...base, question: input.prompt, model: 'test', page: 'P', sources: [] }
  const before = JSON.stringify(old)
  const revised = await investigate(
    { ...input, prompt: 'Keep the case and add an expert.' },
    [],
    start(),
    () => {},
    async (q) => {
      assert.deepEqual(q.history, [])
      assert.match(q.prompt, /add an expert/)
      assert.ok(q.prompt.length <= 4000)
      if (/Gather evidence|final editor|storytelling pass/.test(q.prompt))
        assert.match(q.context, /Old case. \[R1\]/)
      return {
        links: links(),
        answer: q.research.web
          ? 'Q1 | MATCH | Old case documented [W1]\nQ2 | MATCH | New context checked [W3]'
          : heading + 'Old case. [R1]\nNew context. [R2]\n### Picture\nExpert interview.',
      }
    },
    undefined,
    old,
  )
  assert.deepEqual(revised.agent.delta, { kept: 1, added: 1, removed: 0 })
  assert.equal(revised.links[1].title, 'next')
  const turns = [old]
  const approved = saveRevision(turns, old, {
    ...old,
    ...revised,
    question: 'Keep the case and add an expert.',
    originalQuestion: old.question,
  })
  assert.equal(turns.length, 1)
  assert.equal(approved.length, 2)
  assert.equal(JSON.stringify(old), before)
  assert.match(researchPlan(approved[1]).pages[0].title, /R2/)
  await assert.rejects(
    investigate(
      input,
      [],
      start(),
      () => {},
      async () => {
        throw Error('unexpected request')
      },
      undefined,
      { ...old, sources: ['[S1] private'] },
    ),
    /public agent/,
  )
})
test('encoded Commons file aliases share one source identity', () => {
  const key = (p: string) => recordKey({ url: 'https://commons.wikimedia.org/wiki/' + p, title: 'test' })
  assert.equal(key('File%3AA%20B.jpg'), key('File:A_B.jpg'))
})
