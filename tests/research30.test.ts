import test from 'node:test'
import assert from 'node:assert/strict'
import { investigate } from '../src/researchAgent'
import { researchPlan } from '../src/researchBoard'
import type { ResearchInput, ResearchAnswer } from '../src/personal.mjs'
import { formats } from '../src/researchSearch'
const base: ResearchInput = {
  prompt: 'A short video explainer',
  context: '',
  history: [],
  research: { web: true, board: true, visuals: [] },
}
const sample = (answer: string, ...urls: string[]) => ({
  answer,
  links: urls.map((url) => ({ url, title: 'Item' })),
})
const a = sample('Finding [W1]', 'https://public.example/report')
const b = sample(
  'Correction [W1] supports [W2]',
  'https://other.example/record',
  'https://public.example/report?utm_source=other',
)
const p = sample('Data [W1]', 'https://other.example/a.pdf')
const i = sample('Still [W1]', 'https://other.example/photo.jpg')
const v = sample('Clip [W1]', 'https://www.youtube.com/watch?v=ABCDEFGHIJK')
const edit = sample(
  '# Story\n## 00:00–00:30 One\n### Presenter\nLook at this [R1]\n### Picture\nStreet [R4]\n## 00:30–01:00 Two\n### Presenter\nAct now [R1]\n### Picture\nScene [R4]\n### Evidence\nFollow-up [R2]',
)
function run(items: ResearchAnswer[], input = base) {
  const calls: ResearchInput[] = []
  const go = investigate(
    input,
    [...formats],
    new AbortController().signal,
    () => {},
    async (q) => {
      calls.push(q)
      const r = items.shift()
      if (!r) throw Error('No data')
      return r
    },
  )
  return { calls, go }
}
test('agent separates searches and final editing, preserves annotated media, corrections and scene links', async () => {
  const { calls, go } = run([
    a,
    b,
    p,
    i,
    v,
    edit,
    edit,
    sample(
      'Q1 | MATCH | Source one describes this [W1]\nQ2 | CUE | Street direction\nQ3 | MATCH | Source one describes this [W1]\nQ4 | CUE | Scene direction\nQ5 | MATCH | Another source says so [W2]',
      a.links[0].url,
      b.links[0].url,
    ),
  ])
  const r = await go
  assert.equal(r.agent.requests, 8)
  assert.ok(calls.slice(0, 5).every((c) => c.research.web))
  assert.ok(!calls[5].research.web)
  assert.match(calls[5].context, /Correction \[R2\] supports \[R1\]/)
  assert.ok(calls.slice(2, 5).every((c) => !c.context))
  assert.equal(r.links.length, 5)
  assert.deepEqual(r.issues, ['2 scene visuals replaced with production cues.'])
  const plan = researchPlan({ ...r, question: base.prompt, sources: [], page: 'Page', model: 'test' })
  assert.equal(plan.scenes, 2)
  assert.deepEqual(plan.summary, { Web: 2, PDF: 1, Document: 0, Image: 1, YouTube: 1 })
  assert.equal(plan.pages[0].cards.find((c) => c.meta?.researchScene)?.meta?.pictureCue, 'Street')
})
test('public agent refuses hidden project context before first request', async () => {
  for (const input of [
    { ...base, context: 'Private' },
    { ...base, history: [{ role: 'user' as const, content: 'private' }] },
    { ...base, research: { ...base.research, visuals: [{ label: 'test', data: 'private' }] } },
  ]) {
    const { calls, go } = run([], input)
    await assert.rejects(go, /public brief/)
    assert.equal(calls.length, 0)
  }
})
test('no blind retry for unsupported targets, untrusted URLs and invalid citation numbers', async () => {
  const { go } = run([
    a,
    b,
    p,
    i,
    a,
    sample('## One\n[R1] [R62] [W2] [fake](https://untrusted.example/path)'),
  ])
  const r = await go
  assert.ok(r.issues.some((s) => s.includes('YouTube')))
  assert.match(r.issues.join(' '), /Unknown citation/)
  assert.doesNotMatch(r.answer, /untrusted|R62/)
  assert.equal(r.agent.stages[4].outcome, 'Failed')
  assert.ok(r.links.every((l) => !l.url.includes('untrusted')))
})
test('two distinct documents already gathered skip that format search', async () => {
  const { go, calls } = run([
    sample('One [W1] two [W2]', 'https://a.example/1.pdf', 'https://a.example/2.pdf'),
    b,
    i,
    v,
    edit,
  ])
  const r = await go
  assert.equal(calls.length, 7)
  assert.equal(r.agent.stages[2].outcome, 'Skipped')
})
test('quota after initial evidence returns work without attempting another call', async () => {
  let calls = 0
  const r = await investigate(
    base,
    [...formats],
    new AbortController().signal,
    () => {},
    async () => {
      if (++calls === 1) return a
      throw Error('The request limit was reached.')
    },
  )
  assert.equal(calls, 2)
  assert.equal(r.answer, a.answer)
  assert.match(r.issues.join(' '), /quota/)
})
test('cancel, unknown first response and oversized briefs never schedule subsequent searches', async () => {
  let calls = 0
  const ctl = new AbortController()
  await assert.rejects(
    investigate(
      base,
      [...formats],
      ctl.signal,
      () => {},
      async () => {
        if (++calls === 2) ctl.abort()
        return a
      },
    ),
    /abort/i,
  )
  assert.equal(calls, 2)
  const bad = run([sample('Fake [W87]')])
  await assert.rejects(bad.go)
  assert.equal(bad.calls.length, 1)
  const long = run([], { ...base, prompt: 'x'.repeat(3980) })
  await assert.rejects(long.go, /Shorten/)
  assert.equal(long.calls.length, 0)
})
