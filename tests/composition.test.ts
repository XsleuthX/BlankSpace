import test from 'node:test'
import assert from 'node:assert/strict'
import { chatRequest, researchAnswer, deepSeekErrors } from '../src/personal.mjs'
import { composeBoard, compositionInput, wantsCanvas } from '../src/composition'
import { researchPlan } from '../src/researchBoard'
import { gather } from '../src/researchSearch'
import { investigate } from '../src/researchAgent'
import { kinds } from '../src/model'
import { linked } from '../src/creative'
import { briefPrompt, suggestBrief } from '../src/researchBrief'

const links = [
  { url: 'https://example.org/profile', title: 'Profile' },
  { url: 'https://example.org/extra', title: 'Extra' },
]
const assignment = {
  model: 'DeepSeek',
  page: 'Page',
  question: 'A two-day itinerary and 90-second film using all 20 editable node types',
  answer: '# The return\n## First visit\nProfile [W1]',
  sources: [],
  links,
}
const fields = {
  title: 'The return',
  group: ['Opening'],
  scene: ['Shore', 'Visit', 'Return'],
  story: ['A', 'B [W1]', 'C'],
  shot: [
    ['wide', 'detail'],
    ['sign', 'cutaway'],
    ['match', 'wide'],
  ],
  seconds: [12, 34, 18],
  timeline: [
    ['D2 19:00', 'Return', 'Match', 3],
    ['D1 11:00', 'Interview', 'Ask first', 2],
    ['D1 06:30', 'Sunrise', 'Mark', 1],
  ],
  task: ['Check access', 'Call ahead'],
  claim: 'Profile [W1]',
  quote: 'A proposed line',
  reference: 'Rights',
  question: 'What changed?',
  note: 'If it rains',
  chart: 'Estimate',
  data: [
    ['Food', 200],
    ['Rides', 100],
  ],
  palette: ['#001122', '#aabbcc'],
  image: 'photo',
  video: 'wide',
  pdf: 'call sheet',
  clip: 'close',
  audio: 'ambience',
}
const turn = { ...assignment, composition: JSON.stringify(fields) }
const input = {
  prompt: assignment.question,
  context: '',
  history: [],
  research: { board: true, web: true, visuals: [] },
}
const signal = () => new AbortController().signal
test('Flash and Pro use a bounded JSON text pass without history, keys or uncited links', () => {
  assert.ok(wantsCanvas(turn.question))
  const q = compositionInput(turn)
  assert.ok(q.prompt.length <= 4000)
  assert.ok(!q.context.includes('Extra'))
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    const req = chatRequest({ id: 'deepseek', key: 'test-private-key', model }, q, true)
    assert.deepEqual(req.payload.response_format, { type: 'json_object' })
    assert.equal(req.payload.tools, undefined)
    assert.equal(req.payload.model, model)
    assert.ok(!JSON.stringify(req.payload).includes('test-private-key'))
  }
})
test('interactive plan creates twenty native kinds with valid geometry, shot parents, timing and data links', () => {
  const plan = researchPlan(turn)
  assert.equal(plan.composed, true)
  assert.equal(plan.pages.length, 1)
  const { cards, edges } = plan.pages[0]
  const byKind = (k: string) => cards.filter((c) => c.kind === k)
  assert.deepEqual(new Set(cards.map((c) => c.kind)), new Set(kinds))
  const ids = new Set(cards.map((c) => c.id))
  assert.equal(ids.size, cards.length)
  assert.ok(edges.every((e) => ids.has(e.from) && ids.has(e.to)))
  assert.ok(byKind('shot').every((s) => byKind('scene').find((c) => c.id === s.parentId)))
  assert.equal(byKind('scene').at(-1)!.end, 90)
  assert.deepEqual(
    byKind('clip').map((c) => [c.start, c.end]),
    [[60, 90]],
  )
  assert.equal(byKind('source').length, 1)
  assert.ok(linked(byKind('claim')[0], plan.pages[0]).includes(byKind('source')[0]))
  assert.deepEqual(
    linked(byKind('chart')[0], plan.pages[0]).map((c) => c.kind),
    ['data', 'palette'],
  )
  const events = byKind('timeline').flatMap((c) => c.meta?.events as { when: string; cardIds: string[] }[])
  assert.deepEqual(
    events.map((e) => e.when),
    ['06:30:00', '11:00:00', '19:00:00'],
  )
  assert.ok(events.every((e) => ids.has(e.cardIds[0])))
  const main = cards.filter((c) => !c.parentId)
  for (const c of main) {
    const frame = cards.find((g) => g.id === c.groupId)
    if (c.kind !== 'group')
      assert.ok(
        frame &&
          c.x >= frame.x &&
          c.y >= frame.y &&
          c.x + c.w <= frame.x + frame.w &&
          c.y + c.h <= frame.y + frame.h,
      )
    for (const other of main)
      if (c !== other && c.kind !== 'group' && other.kind !== 'group')
        assert.ok(
          c.x + c.w <= other.x ||
            other.x + other.w <= c.x ||
            c.y + c.h <= other.y ||
            other.y + other.h <= c.y,
        )
  }
  assert.equal(researchPlan(turn, false).composed, false)
})
test('reject model URLs and unmatched labels, flag contradictory times and fall back safely on malformed plans', () => {
  const c = composeBoard({
    ...assignment,
    composition: JSON.stringify({
      ...fields,
      claim: 'Check [W2]',
      image: 'https://fake.example/1.png',
      data: [['=1', 'bad']],
      timeline: [
        ['D1 06:30', 'after dark'],
        ['D1 25:80', 'invalid'],
      ],
    }),
  })
  assert.ok(!JSON.stringify(c.board).includes('fake.example'))
  assert.ok(!JSON.stringify(c.board).includes('[W2]'))
  assert.ok(c.issues.some((t) => t.includes('morning time')))
  assert.ok(c.issues.some((t) => t.includes('invalid timeline')))
  assert.ok(c.issues.some((t) => t.includes('data rows')))
  for (const composition of ['{}', 'invalid', 'null', '{"scene":[{}]}']) {
    const plan = researchPlan({ ...assignment, composition })
    assert.ok(!plan.composed && plan.issues.some((x) => x.includes('incomplete')))
  }
})
test('deepseek diagnostics distinguish skipped, empty, unmatched and failed searches', () => {
  const parse = (...content: unknown[]) =>
    researchAnswer({ stop_reason: 'end_turn', content }, true, 'deepseek')
  const results = {
    type: 'web_search_tool_result',
    content: links.map((l) => ({ ...l, type: 'web_search_result' })),
  }
  const line = { type: 'text', text: 'Finding' }
  assert.throws(() => parse(line), /skipped/)
  assert.throws(() => parse({ ...results, content: [] }, line), /no usable results/)
  assert.throws(() => parse(results, line), /did not match/)
  assert.throws(
    () => parse({ ...results, content: [{ type: 'web_search_tool_result_error' }] }, line),
    /unavailable/,
  )
  const res = parse(results, {
    type: 'text',
    text: '[Profile](https://example.org/profile) and more',
    citations: [{ type: 'web_search_result_location', url: links[1].url }],
  })
  assert.deepEqual(res.links, links)
  assert.equal(res.answer, 'Profile [W1] and more [W2]')
})
test('one disclosed retry for a missing search, never for quota or cancellation', async () => {
  for (const [message, count] of [
    [deepSeekErrors[2], 2],
    ['quota', 1],
    ['Request cancelled.', 1],
  ] as const) {
    let calls = 0
    await assert.rejects(
      gather(
        input,
        [],
        signal(),
        () => {},
        async () => {
          calls++
          throw Error(message)
        },
        false,
        true,
      ),
    )
    assert.equal(calls, count)
  }
})
test('long public assignments survive the agent instructions, retry is counted, at most two relay calls overlap', async () => {
  let calls = 0,
    active = 0,
    peak = 0
  const question = 'A public travel video ' + 'more context '.repeat(150) + 'final marker'
  const report = await investigate(
    { ...input, prompt: briefPrompt(question, suggestBrief(question)) },
    ['PDF', 'Image', 'YouTube'],
    signal(),
    () => {},
    async (q) => {
      calls++
      assert.ok(q.prompt.length <= 4000)
      assert.ok((q.prompt + q.context).includes('final marker'))
      if (calls === 1) throw Error(deepSeekErrors[4])
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 2))
      active--
      return q.research.web
        ? { answer: 'Publisher [W1]', links }
        : { answer: '# Story\n## Scene\nAnchor [R1]', links: [] }
    },
    undefined,
    undefined,
    true,
  )
  assert.ok(peak <= 2)
  assert.equal(report.agent.requests, calls)
  assert.ok(report.agent.stages.some((s) => s.name === 'Retry evidence' && s.outcome === 'Done'))
})
test('large production appendices split into separate cards on a conventional one-page board', () => {
  const b = researchPlan(
    {
      ...assignment,
      answer:
        '# Story\n## 00:00–00:30 Opening\n### Presenter\nIntro [W1]\n## Production desk\n' +
        'Long section of itinerary details. '.repeat(400),
    },
    true,
  ).pages[0]
  assert.ok(b.cards.filter((c) => c.meta?.researchDraft).length > 8)
  assert.ok(b.cards.every((c) => c.body.length < 2000))
})
