import test from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '../src/blueprint'
import { gather } from '../src/researchSearch'
import { mediaJobs, fillMedia, wireMedia, pooled } from '../src/scouting'
import { rank, shortQueries, publisherPage, publisherImages } from '../src/visualResearch'
import { applyChanges, repairRows, planInput, plannedRows, findChanges, canRepack } from '../src/completion'
import { overlap } from '../src/design'
import { parse } from '../src/schema'
import { researchPlan } from '../src/researchBoard'
import type { MediaLead } from '../src/mediaScout'
import type { ResearchInput } from '../src/personal.mjs'
const signal = new AbortController().signal
const article = { url: 'https://example.org/harbour?utm_source=test', title: 'Harbour walk' }
const pdf = { url: 'https://example.org/harbour.pdf', title: 'Harbour walk' }
const turn = {
  question: '10-second film. Include meals',
  answer: '## Creative draft\nProposed shot\n## Harbour\nWalking guide [W1]',
  links: [article],
  model: 'test',
  page: 'Private',
  sources: [],
}
const scene = {
  id: 'scene',
  section: 'a',
  type: 'scene',
  title: 'Harbour walk',
  shots: ['Blue harbour', 'Wooden boat'],
  seconds: 10,
  body: 'Look at the water.',
}
const img = {
  id: 'image',
  section: 'b',
  type: 'image',
  title: 'Boat',
  query: 'Harbour walk wooden boats',
  localQuery: 'Bến cảng',
  shortQuery: 'Harbour walk',
  target: 'scene',
  shot: 2,
  refs: ['W1'],
}
const plan = {
  sections: [{ id: 'a' }, { id: 'b' }],
  nodes: [
    scene,
    img,
    { id: 'claim', section: 'a', type: 'claim', title: 'Harbour walk', body: 'Harbour walk', refs: ['W1'] },
  ],
}
const photo: MediaLead = {
  title: 'Harbour walk',
  url: 'https://commons.wikimedia.org/wiki/File:Harbour_walk.jpg',
  width: 900,
  height: 480,
  state: 'Photo loaded',
  credit: 'D Lee',
  licence: 'CC BY',
  node: 'image',
}
const no = async (): Promise<never> => {
  throw Error('Unexpected network')
}
test('publisher lookup is explicit, same-host, HTTPS only and does not render HTML', () => {
  for (const raw of [
    'http://example.org',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]/',
    'https://example.org?a=secret',
    'https://u:p@example.org/',
    'https://foo.local/',
    'javascript:alert(1)',
  ])
    assert.equal(publisherPage(raw), '')
  const found = publisherImages(
    article,
    '<meta property="og:image" content="/harbour.jpg"><img src="//other.org/photo.jpg" alt="Lake"><img src="/logo.png" alt="logo"><script>throw Error()</script><img src="/boats.webp" alt="Boats">',
  )
  assert.deepEqual(
    found.map((x) => x.url),
    ['https://example.org/boats.webp', 'https://example.org/harbour.jpg'],
  )
  assert.equal(mediaJobs(plan, ['Image'], 'Board', turn)[0].page?.url, 'https://example.org/harbour')
})
test('query variants are visible, bounded and rejected if they look private', () => {
  assert.deepEqual(shortQueries(img.query, img.localQuery, img.shortQuery), ['Bến cảng', 'Harbour walk'])
  assert.deepEqual(shortQueries('test@private.example'), [])
  assert.ok(shortQueries('Guide to a public harbour by boat', 'sk-private').every((v) => !v.includes('sk-')))
})
test('ranking prefers the requested orientation, relevant subject and credited material', () => {
  const score = (a: MediaLead) => rank(a, 'Harbour walk', ['Harbour walk'], 'wide')
  assert.ok(
    score(photo) > score({ ...photo, width: 400, height: 800, licence: undefined, credit: undefined }),
  )
  assert.equal(score({ ...photo, title: 'Unrelated' }), -1)
  assert.equal(rank(photo, 'Harbour walk at dawn', ['Harbour walk']), -1)
})
test('matching native citations reach the media scout and unrelated citations stay out', async () => {
  const t = {
    ...turn,
    links: [article, pdf, { ...pdf, url: 'https://example.org/unused.pdf' }],
    answer: '[W1] [W2]',
  }
  let seen = false
  await fillMedia(t, [{ format: 'PDF', query: 'Harbour walk', id: 'p' }], no, signal, async (a) => {
    seen = true
    assert.deepEqual(a.links, [pdf])
    return { assets: [], issues: [] }
  })
  assert.ok(seen)
})
test('retries use the approved local phrase and stop on a usable result', async () => {
  const queries: string[] = []
  const r = await fillMedia(turn, mediaJobs(plan, ['Image'], 'Harbour', turn), no, signal, async (_, q) => {
    queries.push(q)
    return { issues: [], assets: q === 'Bến cảng' ? [{ ...photo, title: q }] : [] }
  })
  assert.deepEqual(queries, [img.query, img.localQuery])
  assert.equal(r.assets[0].node, 'image')
})
test('opted-in formats missing from the blueprint are offered and only actual leads add cards', () => {
  const jobs = mediaJobs(plan, ['Image', 'YouTube', 'PDF'], 'Harbour', turn)
  assert.deepEqual(
    jobs.map((j) => j.format),
    ['Image', 'YouTube', 'PDF'],
  )
  assert.equal(wireMedia(plan, jobs, []).nodes.length, plan.nodes.length)
  const video: MediaLead = {
    node: jobs[1].id,
    title: 'Harbour walk',
    url: 'https://youtu.be/abcdefghijk',
    state: 'Thumbnail loaded',
  }
  const result = compile({ ...turn, assets: [video] }, wireMedia(plan, jobs, [video]))
  assert.equal(result.board.cards.filter((c) => c.kind === 'video').length, 1)
  assert.equal(result.board.cards.filter((c) => c.kind === 'pdf').length, 0)
})
test('storyboard references survive import and preserve shot media and durations', () => {
  const { board } = compile({ ...turn, assets: [photo] }, plan)
  const imported = parse(JSON.parse(JSON.stringify(board)), 'local')
  const shots = imported.cards.filter((c) => c.kind === 'shot')
  assert.equal(shots[0].meta?.frameReference, undefined)
  assert.match(String(shots[1].meta?.frameReference), /Harbour_walk/)
  assert.equal(shots[1].assetId, undefined)
  assert.equal(shots[1].meta?.duration, 5)
  assert.equal(imported.edges.filter((e) => e.label === 'Visual reference').length, 1)
})
test('partial days check only in-window meals, preserving warnings for a full day', () => {
  const validate = (times: string[], labels: string[]) =>
    compile(turn, {
      sections: [{ id: 'a' }],
      nodes: [
        {
          section: 'a',
          id: 't',
          type: 'timeline',
          events: times.map((when, i) => ({ when, title: labels[i] })),
        },
      ],
    }).defects.filter((t) => t.includes('slot'))
  assert.deepEqual(validate(['11:00', '12:30', '18:00', '19:30'], ['Start', 'Lunch', 'Dinner', 'Walk']), [])
  assert.deepEqual(validate(['05:00', '07:00', '10:00', '11:00'], ['Walk', '早餐', 'Pack', 'End']), [])
  assert.equal(validate(['05:00', '10:00', '15:00', '20:00'], ['Walk', 'Read', 'Dance', 'Talk']).length, 3)
})
test('multiple scene targets resolve and a draft is not counted as an uncited finding', () => {
  const p = {
    sections: [{ id: 'a' }],
    nodes: [
      scene,
      { ...scene, id: 'second' },
      {
        section: 'a',
        type: 'timeline',
        id: 'route',
        events: [{ when: '10:00', targets: ['scene', 'second', 'second'] }],
      },
    ],
  }
  const r = researchPlan({ ...turn, question: 'A short film', composition: JSON.stringify(p) })
  assert.ok(!r.issues.some((i) => /no direct citation|No direct schedule link/.test(i)))
  const t = r.pages[0].cards.find((c) => c.kind === 'timeline')
  assert.equal((t!.meta!.events as any)[0].cardIds.length, 2)
})
test('selective completion touches approved targets only and refuses locked or filled slots', () => {
  const { board } = compile(turn, plan),
    before = JSON.stringify(board)
  const row = repairRows(board, []).find((r) => r.target === board.cards.find((c) => c.kind === 'image')!.id)!
  const result = applyChanges(board, [{ row, link: photo }], false)
  assert.equal(JSON.stringify(board), before)
  for (const c of board.cards.filter((c) => c.id !== row.target))
    assert.deepEqual(
      result.cards.find((a) => a.id === c.id),
      c,
    )
  assert.throws(() => applyChanges(result, [{ row, link: photo }], false))
  board.cards.find((c) => c.meta?.designId === 'b')!.locked = true
  assert.throws(() => applyChanges(board, [{ row, link: photo }], false))
  assert.ok(!canRepack(board))
})
test('repairing evidence adds a cited lead without rewriting a claim or private context', async () => {
  const { board } = compile(turn, plan)
  const row = repairRows(board, []).find((r) => r.format === 'Evidence')!
  const results = await findChanges(
    board,
    [row],
    async (req) => {
      assert.equal(req.context, '')
      assert.deepEqual(req.history, [])
      assert.ok(!req.prompt.includes('Look at the water'))
      return { answer: 'Harbour walk [W1]', links: [pdf] }
    },
    signal,
  )
  assert.equal(results.length, 1)
  const next = applyChanges(board, results, false)
  assert.equal(next.cards.length, board.cards.length + 1)
  assert.equal(next.edges.at(-1)?.label, 'Check source')
  assert.deepEqual(
    next.cards.find((x) => x.id === row.target),
    board.cards.find((x) => x.id === row.target),
  )
})
test('the planner cannot introduce targets or URLs, and omits chat and assets', () => {
  const rows = repairRows(compile(turn, plan).board, [])
  const req = planInput(rows, 'Look for a harbour.')
  assert.ok(!req.context.includes('https:'))
  assert.deepEqual(req.research.visuals, [])
  const next = plannedRows(
    rows,
    JSON.stringify({
      jobs: [
        { id: 'other', query: 'Beach' },
        { id: rows[0].id, query: 'Harbour' },
        { id: rows[1].id, query: 'https://example.org' },
      ],
    }),
  )
  assert.equal(next.length, 1)
  assert.equal(next[0].target, rows[0].target)
})
test('layout-only review preserves content and timing without overlaps or mutation', () => {
  const { board } = compile(turn, plan)
  const next = applyChanges(board, [], true)
  assert.notEqual(board, next)
  for (const [i, c] of next.cards.entries()) {
    assert.equal(c.body, board.cards[i].body)
    assert.equal(c.start, board.cards[i].start)
    for (const a of next.cards.slice(0, i))
      if (!a.parentId && !c.parentId && a.groupId === c.groupId) assert.ok(!overlap(a, c))
  }
})
test('bounded queue preserves input order and honours cancellation', async () => {
  let active = 0,
    max = 0
  const result = await pooled(
    [1, 2, 3, 4, 5],
    2,
    async (i) => {
      active++
      max = Math.max(active, max)
      await new Promise((r) => setTimeout(r, 4))
      active--
      return i
    },
    signal,
  )
  assert.equal(max, 2)
  assert.deepEqual(result, [1, 2, 3, 4, 5])
  await assert.rejects(pooled([1], 2, async () => 0, AbortSignal.abort()))
})
test('optional verification and an independent format request overlap with stable citation numbering', async () => {
  const input: ResearchInput = {
    prompt: 'Harbour',
    context: '',
    history: [],
    research: { board: true, web: true, visuals: [] },
  }
  let calls = 0,
    active = 0,
    max = 0
  const result = await gather(
    input,
    ['PDF'],
    signal,
    () => {},
    async () => {
      const n = ++calls
      active++
      max = Math.max(active, max)
      await new Promise((r) => setTimeout(r, n === 2 ? 10 : 1))
      active--
      return {
        answer: 'Harbour walk [W1]',
        links: [n === 1 ? article : n === 2 ? { title: 'Update', url: 'https://example.org/update' } : pdf],
      }
    },
    true,
  )
  assert.equal(max, 2)
  assert.equal(result.links[2].url, pdf.url)
  assert.match(result.answer, /\[W3\]/)
})
