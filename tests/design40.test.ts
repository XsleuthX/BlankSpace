import test from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '../src/blueprint'
import { designBoard, designInput, mediaJobs, fillMedia } from '../src/designer'
import { defaultDesign, layouts, overlap, styleOf, catalogue } from '../src/design'
import { composeBoard } from '../src/composition'
import { researchRequest, researchAnswer, type ResearchInput } from '../src/personal.mjs'
import { parse } from '../src/schema'
import { kinds } from '../src/model'
import { researchPlan } from '../src/researchBoard'
import { suggestBrief } from '../src/researchBrief'
import { type Exchange } from '../src/conversation'

const turn: Exchange = {
  model: 'offline',
  page: 'P',
  sources: [],
  question: 'Plan a 90-second film. Budget VND 3,000,000 including reserve.',
  answer: '## Morning\nLocal source [W1]',
  links: [{ url: 'https://example.org/lake', title: 'Lake' }],
  brief: { ...suggestBrief('a film'), layout: 'interactive' },
}
const plan = {
  title: 'Secret Title',
  design: { concept: 'Look at light', layout: 'flow', palette: ['#144395'] },
  sections: ['story', 'schedule', 'figures', 'research', 'mood'].map((id) => ({
    title: id,
    id,
    layout: 'grid',
  })),
  nodes: [
    {
      type: 'scene',
      section: 'story',
      id: 'first',
      title: 'Dawn',
      seconds: 45,
      body: 'Look closer.',
      shots: ['Glint', 'Portrait'],
      refs: ['W1'],
    },
    {
      type: 'scene',
      section: 'story',
      id: 'last',
      title: 'Evening',
      seconds: 45,
      body: 'Return.',
      shots: ['Match'],
    },
    {
      type: 'timeline',
      section: 'schedule',
      id: 'day',
      events: [
        { when: '06:00', title: 'Sun', target: 'first' },
        { when: '18:00', title: 'Payoff', target: 'last' },
      ],
    },
    { type: 'task', section: 'schedule', id: 'contact', items: ['Ask permission'] },
    {
      type: 'data',
      section: 'figures',
      id: 'budget',
      rows: [
        ['Food', 2000000],
        ['Reserve', 1000000],
      ],
    },
    { type: 'chart', section: 'figures', id: 'compare', target: 'budget' },
    { type: 'claim', section: 'research', id: 'finding', refs: ['W1'] },
    { type: 'clip', section: 'story', id: 'cue', start: 2, end: 9, target: 'video' },
    { type: 'palette', section: 'mood', id: 'inks' },
    ...['question', 'note', 'quote', 'reference', 'video', 'pdf', 'image', 'audio'].map((type) => ({
      type,
      section: 'research',
      id: type,
      query: 'Old Town ' + type,
    })),
  ],
  connections: [{ from: 'first', to: 'last', relationship: 'next' }],
}
const options = {
  design: defaultDesign(),
  keywords: 'Lake',
  targets: [],
  repair: true,
  approve: async () => [],
}
const signal = new AbortController().signal
const run = (draft: unknown) => ({ answer: JSON.stringify(draft), links: [] })
test('native 20-type board stays editable and connected after project import', () => {
  const t = { ...turn, composition: JSON.stringify(plan) }
  const { board, defects } = composeBoard(t)
  assert.deepEqual(defects, [])
  assert.deepEqual(new Set(board.cards.map((c) => c.kind)), new Set(kinds))
  assert.deepEqual(new Set(Object.keys(catalogue)), new Set(kinds))
  assert.equal(board.cards.filter((c) => c.kind === 'source').length, 1)
  assert.equal(board.cards.find((c) => c.kind === 'clip')?.start, 2)
  assert.equal(board.cards.filter((c) => c.kind === 'shot').length, 3)
  const copy = parse(JSON.parse(JSON.stringify(board)), 'local')
  assert.equal(copy.cards.length, board.cards.length)
  const events = copy.cards.find((c) => c.kind === 'timeline')!.meta!.events as { cardIds: string[] }[]
  assert.equal(events[1].cardIds[0], copy.cards.find((c) => c.title === 'Evening')!.id)
  assert.equal(researchPlan(t).composed, true)
  assert.ok(copy.edges.every((e) => [e.from, e.to].every((id) => copy.cards.some((c) => c.id === id))))
  assert.ok(!/Secret Title|Lake|Dawn|Portrait|https:/.test(JSON.stringify(styleOf(board))))
})
for (const layout of layouts)
  test('collision-free at both levels · ' + layout, () => {
    const { board } = compile(turn, {
      ...plan,
      design: { layout },
      sections: plan.sections.map((s) => ({ ...s, layout })),
    })
    for (const a of board.cards) {
      if (a.parentId) continue
      for (const z of board.cards)
        if (!z.parentId && a !== z && a.groupId === z.groupId) assert.ok(!overlap(a, z))
      if (a.groupId) {
        const g = board.cards.find((g) => g.id === a.groupId)!
        assert.ok(g.x <= a.x && g.y <= a.y && g.x + g.w >= a.x + a.w && g.y + g.h >= a.y + a.h)
      }
    }
  })
test('editorial guardrails catch schedule, permissions, evidence, budget and duration gaps', () => {
  const s = JSON.stringify(plan)
    .replace('2000000', '400000')
    .replace('"target":"last"', '"target":"absent"')
    .replace('Look closer.', 'We asked permission.')
    .replaceAll('W1', 'W22')
    .replace('45,', '24,')
  const flags = compile(turn, JSON.parse(s)).defects.join(' ')
  for (const term of ['schedule', 'Runtime', 'Unknown source', 'Unknown event', 'consent', 'allocated'])
    assert.ok(flags.includes(term), flags)
})
test('model cannot set executable fields, files, native IDs or arbitrary source URLs', () => {
  const { board } = compile(turn, {
    ...plan,
    nodes: [
      {
        type: 'source',
        id: 'n',
        section: 'story',
        url: 'javascript:alert(1)',
        assetId: 'private',
        refs: ['W99'],
      },
    ],
    connections: [],
  })
  assert.ok(board.cards.every((c) => c.id !== 'n' && !c.assetId && !c.url))
  assert.throws(() => compile(turn, { ...plan, nodes: [...plan.nodes, plan.nodes[0]] }))
})
test('media approval respects filters, removes duplicate results and binds a hit only to its target', async () => {
  const p = {
    nodes: [
      { type: 'image', query: 'Lake dawn', id: 'a' },
      { type: 'image', query: 'Lake night', id: 'b' },
      { type: 'pdf', query: 'Report', id: 'c' },
      { type: 'image', query: 'skip@example.org', id: 'd' },
    ],
  }
  const jobs = mediaJobs(p, ['Image'], 'Lake')
  assert.equal(jobs.length, 2)
  assert.deepEqual(mediaJobs(p, ['PDF'], ''), [])
  const t = await fillMedia(
    turn,
    jobs,
    async () => run(plan),
    signal,
    async (t, query) => {
      assert.deepEqual(t.links, [])
      return {
        assets: [{ title: query, url: 'https://example.org/same.jpg', state: 'Photo loaded' }],
        issues: [],
      }
    },
  )
  assert.deepEqual(
    t.assets.map((x) => x.node),
    ['a'],
  )
  assert.ok(t.issues.some((s) => s.includes('Lake night')))
})
for (const [id, model] of [
  ['openai', 'gpt-6.3-astra'],
  ['openai', 'gpt-5.4-mini'],
  ['anthropic', 'claude-sonnet-4-6'],
  ['deepseek', 'deepseek-flash'],
] as const) {
  test(model + ' · offline request and response contract', async () => {
    const input = designInput(turn, defaultDesign())
    assert.ok(input.prompt.length < 4000)
    const wire = researchRequest({ id, model, key: 'local-synthetic-only' }, input)
    assert.equal(wire.payload.tools, undefined)
    assert.ok(!JSON.stringify(wire.payload).includes('local-synthetic-only'))
    const text = JSON.stringify(plan)
    const raw =
      id === 'openai'
        ? {
            status: 'completed',
            output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }],
          }
        : { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
    const result = await designBoard(
      turn,
      options,
      async () => researchAnswer(raw, false, id),
      signal,
      () => {},
    )
    assert.equal(composeBoard(result).scenes, 2)
  })
}
test('Director refuses destructive edits, no visual upload by default', async () => {
  const calls: ResearchInput[] = []
  const result = await designBoard(
    turn,
    { ...options, design: { ...options.design, mode: 'Director' } },
    async (i) => {
      calls.push(i)
      return run(calls.length === 1 ? plan : { ...plan, nodes: plan.nodes.slice(0, 2) })
    },
    signal,
    () => {},
  )
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[1].research.visuals, [])
  assert.equal(result.composition, JSON.stringify(plan))
})
test('malformed draft has a single bounded repair and cancellation stops generation', async () => {
  let calls = 0
  const result = await designBoard(
    turn,
    options,
    async () => (++calls === 1 ? run({}) : run(plan)),
    signal,
    () => {},
  )
  assert.equal(calls, 2)
  assert.equal(composeBoard(result).scenes, 2)
  await assert.rejects(
    designBoard(
      turn,
      options,
      async () => run(plan),
      AbortSignal.abort(),
      () => {},
    ),
  )
})
test('a short visual brief can omit every film and research card', () => {
  const { board } = compile(
    { ...turn, question: 'Colour study' },
    {
      sections: [{ id: 'a' }],
      nodes: [{ id: 'colors', type: 'palette', section: 'a', colors: ['#fefe00', '#ff0000'] }],
    },
  )
  assert.deepEqual(
    board.cards.map((c) => c.kind),
    ['group', 'palette'],
  )
})

test('museum rain plan at closing time fails local validation', () => {
  const p = JSON.parse(JSON.stringify(plan))
  p.nodes[2].events[1] = {
    when: '17:00',
    title: 'Museum',
    opens: '08:00',
    closes: '17:00',
    target: 'last',
  }
  assert.match(compile(turn, p).defects.join(), /outside supplied opening hours/)
})
test('replaces a mismatched budget only when a repair passes validation', async () => {
  const bad = JSON.parse(JSON.stringify(plan))
  bad.nodes[4].rows[0][1] = 100
  let n = 0
  const t = await designBoard(
    turn,
    options,
    async () => run(++n === 1 ? bad : plan),
    signal,
    () => {},
  )
  assert.equal(n, 2)
  assert.deepEqual(composeBoard(t).defects, [])
})
test('an unavailable media service preserves a completed draft', async () => {
  const result = await fillMedia(
    turn,
    [{ format: 'Image', id: 'pic', query: 'Bridge' }],
    async () => run(plan),
    signal,
    async () => {
      throw Error('Unavailable')
    },
  )
  assert.equal(result.assets.length, 0)
  assert.equal(result.answer, turn.answer)
})
test('five representative use cases keep different node selections with every adapter', () => {
  const cases = [
    ['itinerary', 'timeline', 'scene', 'task'],
    ['investigation', 'claim', 'question', 'source'],
    ['campaign', 'palette', 'image'],
    ['comparison', 'data', 'chart'],
    ['history', 'timeline', 'reference', 'story'],
  ]
  for (const [title, ...types] of cases) {
    const p = {
      title,
      sections: [{ id: 'a' }],
      nodes: types.map((type) => ({
        id: type,
        section: 'a',
        type,
        refs: type === 'claim' || type === 'source' ? ['W1'] : [],
        target: 'data',
        rows: [
          ['A', 2],
          ['B', 3],
        ],
        events: [{ when: '2021', title: 'Start' }],
        shots: ['Archive'],
        seconds: 30,
      })),
    }
    for (const id of ['openai', 'anthropic', 'deepseek'] as const) {
      const text = JSON.stringify(p)
      const raw =
        id === 'openai'
          ? {
              status: 'completed',
              output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }],
            }
          : { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
      const t = { ...turn, question: title, composition: researchAnswer(raw, false, id).answer }
      const actual = composeBoard(t).board.cards.map((c) => String(c.kind))
      assert.ok(types.every((k) => actual.includes(k)))
      if (title === 'campaign') assert.ok(!actual.includes('scene'))
    }
  }
})
