import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, inputKind, localPlan, scope, steps, validPlan } from '../src/workflow.ts'
import {
  bounds,
  branch,
  card,
  fresh,
  grid,
  remap,
  time,
  tree,
  type Board,
  type Card,
  type Flow,
  type Plan,
} from '../src/model.ts'

const simple: Plan = { title: 'Research', view: 'map', outputs: [], filters: [], notes: [] }
function workflow(plan: Plan, inputIds: string[] = []): Flow {
  return { prompt: 'Organise material', provider: 'Local', plan, inputIds, ids: [], step: 0, log: [] }
}
const ids = (items: Card[]) => items.map((c) => c.id)

test('Local outlines make bilingual branches, keeping the parent before children', () => {
  for (const [prompt, expected] of [
    ['Mind map: Interviews, Evidence, Visuals', ['Interviews', 'Evidence', 'Visuals']],
    [
      'Mind map about Tokyo: Last train; Night shift\nFirst light',
      ['Last train', 'Night shift', 'First light'],
    ],
    ['思维导图 夜间交通：采访、数据，路线；待确认', ['采访', '数据', '路线', '待确认']],
  ] as const) {
    const p = localPlan(prompt)
    assert.ok(validPlan(p))
    assert.equal(p.view, 'map')
    assert.deepEqual(
      p.notes.slice(1).map((n) => n.title),
      expected,
    )
    assert.ok(p.notes.slice(1).every((n) => n.parent === 0))
    assert.equal(p.notes[0].parent, undefined)
    assert.deepEqual(p.outputs, [])
  }
})

test('Source requests are distinguished from handoff destinations', () => {
  const cases = [
    [
      'Import a Transcriber project, show only quotes and clips in a table, export to First Cut',
      'transcriber',
      'table',
      ['quote', 'clip'],
      ['firstcut'],
    ],
    [
      'Read my saved First Cut project as a mood board and send to Transcriber',
      'firstcut',
      'mood',
      [],
      ['transcriber'],
    ],
    [
      '导入 Transcriber，筛选引语和片段，转成思维导图，导出给 First Cut',
      'transcriber',
      'map',
      ['quote', 'clip'],
      ['firstcut'],
    ],
    ['读取 First Cut，只看镜头，生成表格并导出 CSV', 'firstcut', 'table', ['shot'], ['csv']],
    ['Create a mood board for First Cut', undefined, 'mood', [], ['firstcut']],
    ['Table of tasks only and export CSV', undefined, 'table', ['task'], ['csv']],
  ] as const
  for (const [prompt, input, view, filters, outputs] of cases) {
    const p = localPlan(prompt)
    assert.equal(inputKind(prompt), input, prompt)
    assert.equal(p.view, view, prompt)
    assert.deepEqual(p.filters, filters, prompt)
    assert.deepEqual(p.outputs, outputs, prompt)
    assert.ok(validPlan(p))
  }
})

test('Local planning avoids inventing research, treating URL colons as notes or generating unbounded outlines', () => {
  assert.throws(() => localPlan('Find reliable information about the topic'))
  assert.deepEqual(localPlan('Canvas https://example.org/research').notes, [])
  assert.equal(
    localPlan('Mind map: ' + Array.from({ length: 50 }, (_, i) => 'item ' + i).join(', ')).notes.length,
    30,
  )
})

test('Plan validation rejects invalid targets, references and cyclic or oversized drafts', () => {
  const note = { title: 'Title', body: 'Text' }
  assert.ok(validPlan({ ...simple, notes: [note, { ...note, parent: 0, sourceIds: ['q'] }] }))
  for (const bad of [
    null,
    {},
    { ...simple, view: 'flow' },
    { ...simple, outputs: ['constructor'] },
    { ...simple, filters: ['unknown'] },
    { ...simple, notes: Array(31).fill(note) },
    { ...simple, notes: [{}] },
    { ...simple, notes: [{ ...note, sourceIds: [42] }] },
    { ...simple, notes: [{ ...note, parent: 0 }] },
    { ...simple, notes: [{ ...note, parent: 1 }, note] },
    { ...simple, notes: [note, { ...note, parent: -1 }] },
  ]) {
    assert.equal(validPlan(bad), false)
  }
})

test('Steps preserve selection and require review before each plan’s exports', () => {
  const p: Plan = {
    ...simple,
    filters: ['quote'],
    outputs: ['firstcut', 'csv'],
    notes: [
      { title: 'Outline', body: 'Author notes', sourceIds: ['q', 'q', 'other', 'gone', 'image'] },
      { title: 'Opening', body: 'Quote to verify', parent: 0 },
    ],
  }
  const flow = workflow(p, ['q', 'image'])
  const cards = [
    card({ id: 'other', kind: 'quote' }),
    card({ id: 'q', kind: 'quote', x: -500, y: -280 }),
    card({ id: 'image', kind: 'image', x: 530 }),
  ]
  const board: Board = { ...fresh(), flow, cards, edges: [{ id: 'existing', from: 'q', to: 'image' }] }
  const before = structuredClone(board)
  assert.deepEqual(steps(flow), ['input', 'filter', 'draft', 'view', 'review', 'firstcut', 'csv'])
  assert.deepEqual(ids(scope(board, flow)), ['q', 'image'])
  const loaded = advance(board)
  assert.deepEqual(loaded.flow!.ids, ['q', 'image'])
  const filtered = advance(loaded)
  assert.deepEqual(filtered.flow!.ids, ['q'])
  const drafted = advance(filtered)
  assert.deepEqual(board, before, 'running steps must not change the undo snapshot')
  const added = drafted.cards.slice(cards.length)
  assert.deepEqual(drafted.flow!.ids, ids(added))
  assert.deepEqual(
    added.map((n) => n.title),
    ['Outline', 'Opening'],
  )
  assert.ok(added.every((c) => c.x >= 530 + cards[2].w))
  assert.equal(added[1].parentId, added[0].id)
  assert.equal(added[0].meta?.agent, 'Local')
  assert.deepEqual(
    drafted.edges.filter((e) => e.label === 'Source').map((e) => [e.from, e.to]),
    [['q', added[0].id]],
  )
  assert.ok(drafted.edges.some((e) => e.from === added[0].id && e.to === added[1].id))
  const prepared = advance(drafted)
  assert.equal(steps(flow)[prepared.flow!.step], 'review')
  let complete = advance(prepared)
  assert.equal(steps(flow)[complete.flow!.step], 'firstcut')
  complete = advance(advance(complete))
  assert.equal(complete.flow!.step, steps(flow).length)
  assert.equal(complete.flow!.log.length, steps(flow).length)
  assert.equal(advance(complete), complete)
  assert.equal(complete.cards.length, 5)
})

test('Empty inputs, explicit imports and empty matches do not silently widen scope', () => {
  const b = { ...fresh(), flow: workflow(simple) }
  assert.throws(() => advance(b), /import|cards/i)
  const source = card({ id: 'fresh', kind: 'clip' })
  const board = {
    ...fresh(),
    cards: [card({ id: 'old', kind: 'quote' }), source],
    flow: workflow({ ...simple, filters: ['quote'] }),
  }
  assert.deepEqual(ids(scope(board, board.flow)), ['old', 'fresh'])
  assert.deepEqual(scope(board, workflow(simple, ['removed'])), [])
  const loaded = advance(board, [source])
  assert.deepEqual(loaded.flow!.ids, ['fresh'])
  assert.throws(() => advance(loaded), /matching|filter/i)
  assert.equal(loaded.flow!.step, 1)
  const fromNothing = advance(advance({ ...fresh(), flow: workflow(localPlan('Mind map: First, Second')) }))
  assert.equal(fromNothing.cards.length, 3)
  assert.equal(fromNothing.edges.length, 2)
})

import { connectAI, requestPlan, disconnectAI } from '../src/ai.ts'
async function connectMock() {
  const real = globalThis.fetch
  const model = { id: 'openai' as const, model: 'gpt-5.4-mini' }
  globalThis.fetch = async () => Response.json({ ok: true, provider: model.id, model: model.model })
  try {
    await connectAI(
      { base: 'https://planner.example', token: 'fake-test-token-for-connecting-to-provider' },
      model,
    )
  } finally {
    globalThis.fetch = real
  }
}
test('AI requests send bounded text context and reject oversized requests before any network call', async (t) => {
  await connectMock()
  t.after(disconnectAI)
  let sent: any
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://planner.example/api/plan')
    assert.equal(init.method, 'POST')
    sent = JSON.parse(String(init.body))
    return Response.json(simple)
  })
  const c = card({
    id: 'q',
    kind: 'quote',
    title: 'A'.repeat(600),
    body: 'B'.repeat(5100),
    url: 'https://example.org/private',
    media: 'do-not-send',
    meta: { record: 'not selected' },
  })
  assert.deepEqual(await requestPlan('Organise', [c]), simple)
  assert.equal(sent.prompt, 'Organise')
  assert.deepEqual(sent.context, [
    { id: 'q', kind: 'quote', title: 'A'.repeat(500), body: 'B'.repeat(5000) },
  ])
  await assert.rejects(
    requestPlan(
      'Too many',
      Array.from({ length: 101 }, () => card()),
    ),
  )
  await assert.rejects(requestPlan('Too long', Array(20).fill(c)))
  assert.equal(fetchMock.mock.callCount(), 1)
})

test('AI plans with invalid draft references or a failed response cannot be executed', async (t) => {
  await connectMock()
  t.after(disconnectAI)
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ...simple, notes: [{ title: 'Self', body: '', parent: 0 }] }),
  )
  await assert.rejects(requestPlan('Organise', []), /invalid/i)
  mock.mock.mockImplementation(async () => Response.json({ error: 'Unavailable' }, { status: 503 }))
  await assert.rejects(requestPlan('Organise', []), /Unavailable/)
})

test('Tree layout respects explicit parents, folds descendants and leaves freeform coordinates alone', () => {
  const cards = [
    card({ id: 'root', x: -200 }),
    card({ id: 'a', parentId: 'root', collapsed: true }),
    card({ id: 'b', parentId: 'a', x: 500 }),
    card({ id: 'c', parentId: 'b' }),
    card({ id: 'sibling' }),
    card({ id: 'orphan', parentId: 'missing' }),
  ]
  const edges = [
    { id: 'branch', from: 'root', to: 'sibling' },
    { id: 'cross', from: 'sibling', to: 'b' },
  ]
  const snapshot = structuredClone(cards)
  const view = tree(cards, edges)
  assert.deepEqual(new Set(ids(view.cards)), new Set(['root', 'a', 'sibling', 'orphan']))
  assert.ok(view.edges.every((e) => !['b', 'c'].includes(e.to)))
  assert.ok(view.edges.some((e) => e.from === 'root' && e.to === 'a'))
  assert.deepEqual(branch(cards, ['a']), new Set(['a', 'b', 'c']))
  assert.deepEqual(cards, snapshot)
  const expanded = tree(
    cards.map((c) => ({ ...c, collapsed: false })),
    edges,
  )
  assert.equal(expanded.cards.length, cards.length)
  assert.equal(new Set(ids(expanded.cards)).size, cards.length)
  assert.equal(expanded.children.get('a')?.[0].id, 'b')
})

test('Cycles in parent links or graph edges terminate without duplicating nodes', () => {
  const items = [
    card({ id: 'x', parentId: 'y' }),
    card({ id: 'y', parentId: 'x' }),
    card({ id: 'z', parentId: 'z' }),
  ]
  assert.deepEqual(branch(items, ['x']), new Set(['x', 'y']))
  assert.deepEqual(branch(items, ['z']), new Set(['z']))
  const view = tree(items, [{ id: 'bad', from: 'x', to: 'gone' }])
  assert.deepEqual(ids(view.cards).sort(), ['x', 'y', 'z'])
  assert.ok(view.cards.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)))
  assert.ok(!view.edges.some((e) => e.id === 'bad'))
})

test('Duplicate/merge rekeys parent links and timestamp references, dropping external edges', () => {
  const items = [
    card({ id: 'parent', kind: 'group' }),
    card({
      id: 'child',
      parentId: 'parent',
      kind: 'timeline',
      meta: { timestamps: [{ id: 'stamp', linkedGroupId: 'parent' }] },
    }),
  ]
  const result = remap(
    items,
    [
      { id: 'keep', from: 'parent', to: 'child', c1: { x: 3, y: 4 } },
      { id: 'drop', from: 'child', to: 'other' },
    ],
    10,
    -5,
  )
  const [p, c] = result.cards
  assert.notEqual(p.id, 'parent')
  assert.notEqual(c.id, 'child')
  assert.equal(c.parentId, p.id)
  const stamp = (c.meta?.timestamps as { id: string; linkedGroupId: string }[])[0]
  assert.notEqual(stamp.id, 'stamp')
  assert.equal(stamp.linkedGroupId, p.id)
  assert.equal(result.edges.length, 1)
  assert.deepEqual([result.edges[0].from, result.edges[0].to], [p.id, c.id])
  assert.deepEqual(result.edges[0].c1, { x: 13, y: -1 })
})

test('Grid and time helpers handle negative origins, tall cards, zero seconds and short ranges', () => {
  const original = [
    card({ x: -40, y: -20, w: 250, h: 420 }),
    card({ w: 300, h: 100 }),
    card({ start: 0, end: 1.25 }),
  ]
  assert.deepEqual(bounds(original), { x: -40, y: -20, w: 340, h: 420 })
  const arranged = grid(original, 2)
  assert.ok(arranged[2].y >= arranged[0].y + arranged[0].h)
  assert.equal(time(original[2]), '00:00 – 00:01.250')
  assert.equal(time(original[0]), '')
  assert.deepEqual(bounds([]), { x: 0, y: 0, w: 1, h: 1 })
})

import { analysisCards, applyAnalysis } from '../src/workflow.ts'
test('Planning after an import uses only the reviewed source and keeps approval ahead of handoff', () => {
  const one = card({ id: 'one', kind: 'quote' }),
    extra = card({ id: 'extra', kind: 'shot' })
  const b = {
    ...fresh(),
    cards: [one, extra, card({ id: 'old', kind: 'quote' })],
    flow: {
      ...workflow({ ...simple, filters: ['quote'], outputs: ['firstcut'] }),
      input: 'transcriber' as const,
      analyze: true,
    },
  }
  const gathered = advance(advance(b, [one, extra]))
  assert.deepEqual(analysisCards(gathered), [one])
  assert.equal(steps(gathered.flow!)[gathered.flow!.step], 'analyze')
  assert.throws(() => advance(gathered), /review/i)
  assert.throws(
    () =>
      applyAnalysis(
        gathered,
        { ...simple, notes: [{ title: 'test', body: 'value', sourceIds: ['old'] }] },
        'Test',
      ),
    /source/,
  )
  const planned = applyAnalysis(
    gathered,
    { ...simple, notes: [{ title: 'select', body: 'value', sourceIds: ['one'] }] },
    'Test',
  )
  assert.deepEqual(steps(planned.flow!), [
    'input',
    'filter',
    'analyze',
    'draft',
    'view',
    'review',
    'firstcut',
  ])
  assert.equal(planned.cards.length, 3)
  assert.equal(advance(planned).edges[0].from, 'one')
  assert.throws(() => applyAnalysis(planned, simple, 'Test'))
})
