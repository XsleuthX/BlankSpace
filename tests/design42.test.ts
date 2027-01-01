import test from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '../src/blueprint'
import { citationIndex } from '../src/citations'
import { researchPlan } from '../src/researchBoard'
import { schedule, runtime, paceDraft } from '../src/nodeCompiler'
import { designBoard, designInput } from '../src/designer'
import { defaultDesign, overlap } from '../src/design'
import { mediaJobs, fillMedia, wireMedia } from '../src/scouting'
import { gather } from '../src/researchSearch'
import { findings } from '../src/evidence'
import { referenceOnly } from '../src/visualResearch'
import { articlePhotos } from '../src/mediaScout'
import { parse } from '../src/schema'
import { type Exchange } from '../src/conversation'
import type { ResearchInput } from '../src/personal.mjs'
const turn: Exchange = {
  model: 'test',
  question: 'Make an exhibit',
  answer: 'Field observations [W1]',
  links: [{ title: 'Field log', url: 'https://example.org/log' }],
  page: 'Test',
  sources: [],
}
const spec = (nodes: object[]) => ({
  sections: [{ id: 'g', title: 'Test' }],
  nodes: nodes.map((x, i) => ({ section: 'g', id: 'n' + i, ...x })),
})
const run = (nodes: object[], question = turn.question) => compile({ ...turn, question }, spec(nodes))
const signal = new AbortController().signal
const no = async (): Promise<never> => {
  throw Error('Unexpected network')
}
const scene = {
  type: 'scene',
  title: 'Window',
  body: 'Light moves.',
  shots: ['Wide window', 'Hands'],
  seconds: 20,
}
test('focus mode hides only labelled research links and preserves file and manual connections', () => {
  const { board: b } = run([{ type: 'claim', refs: ['W1'] }, { type: 'pdf' }, { type: 'note' }])
  const source = b.cards.find((c) => c.kind === 'source')!
  b.edges.push({ id: 'x', from: source.id, to: b.cards.at(-2)!.id, label: 'custom' })
  const prior = JSON.stringify(b)
  const { hidden, refs } = citationIndex(b.cards, b.edges)
  assert.equal(hidden.size, 1)
  assert.equal(refs.get(b.edges[0].from)![0], source)
  assert.equal(JSON.stringify(b), prior)
})
test('convert schedule text, preserve range ends, tolerate markdown and Chinese', () => {
  const text = '07:00–08:30 Open; 08:30–10:30 Design; 10:30–12:00 Review; 12:00–13:00 Lunch'
  assert.equal(schedule(text).length, 4)
  assert.equal(schedule('09:00 签到；10:00 讨论').length, 2)
  const { board } = run([{ type: 'note', title: 'Agenda', body: text }])
  const events = board.cards.find((c) => c.kind === 'timeline')!.meta!.events as any[]
  assert.equal(events[0].detail, 'Until 08:30')
  assert.equal(events[2].when, '10:30:00')
  assert.equal(schedule('10:99 Bad').length, 0)
  assert.equal(schedule('- **07:00–08:30** Open\n- **08:30–09:00** Wrap').length, 2)
})
test('budget accounting excludes subtotal and total exactly once, keeps reserves and unallocated funds', () => {
  const body =
    'Item,Value\nTickets,200000\nMeals,900000\nSnacks,150000\nRain,250000\nTransport,200000\nFilm,200000\nSubtotal,1900000\n"Reserve, about 30–40%",900000\nTotal estimate,2800000\n"Unallocated under 3,000,000",200000'
  const { board, defects } = run(
    [{ type: 'data', title: 'Budget', body }],
    'Budget VND 3,000,000 including reserve',
  )
  assert.deepEqual(defects, [])
  const grid = board.cards.find((c) => c.kind === 'data')!.body
  assert.doesNotMatch(grid, /subtotal|total estimate/i)
  assert.match(grid, /900000/)
  assert.match(
    run([{ type: 'data', title: 'Budget', body: body.replace('2800000', '3800000') }]).defects.join(),
    /Reported total/,
  )
})
test('non-financial datasets retain totals and reject malformed numbers or formula cells', () => {
  const { board, defects } = run([
    {
      type: 'data',
      title: 'Inventory',
      rows: [
        ['Total', 5],
        ['=x', '1,500'],
        ['Range', '10-20'],
      ],
    },
  ])
  assert.match(board.cards[1].body, /Total,5\n'=x,1500/)
  assert.match(defects.join(), /numeric/)
})
test('an inline chart gains a native table and a link', () => {
  const { board, defects } = run([
    {
      type: 'chart',
      title: 'Station users',
      rows: [
        { label: 'East', value: '85' },
        { label: 'West', value: 49 },
      ],
    },
  ])
  assert.deepEqual(defects, [])
  assert.equal(board.edges.length, 1)
  assert.equal(board.cards.find((c) => c.kind === 'data')!.body, 'Item,Value\nEast,85\nWest,49')
})
test('recover structured and prose shots, retime a small gap with integral positive shots', () => {
  const p = spec([
    { ...scene, shots: 'Wide; detail' },
    { ...scene, seconds: 25, shots: [{ description: 'Glass' }] },
    { ...scene, seconds: 35 },
  ])
  assert.equal(runtime('15 minute walk and a 90-second short film')?.seconds, 90)
  assert.match(paceDraft(p, '90 second film')!, /80s to 90s/)
  const { board, defects } = compile({ ...turn, question: '90-second film' }, p)
  assert.deepEqual(defects, [])
  const shots = board.cards.filter((c) => c.kind === 'shot')
  assert.equal(shots.length, 5)
  assert.equal(
    shots.reduce((v, s) => v + Number(s.meta?.duration), 0),
    90,
  )
  assert.equal(paceDraft(p, '120-second film'), undefined)
})
test('mandatory final review identifies empty tools, absent evidence, bad dates and broken durations', () => {
  const p = spec([
    { type: 'timeline' },
    { type: 'data' },
    { type: 'claim', refs: ['W22'] },
    { type: 'scene', seconds: 10 },
    { type: 'timeline', events: [{ when: '2025-02-30', title: 'Day' }] },
  ])
  const r = researchPlan({ ...turn, question: '30-second film', composition: JSON.stringify(p) })
  for (const pattern of [
    /Empty timeline/,
    /numeric/,
    /Unknown source/,
    /shot directions/,
    /event order/,
    /Runtime/,
  ])
    assert.match(r.blockers.join(), pattern)
})
test('cited independent checks carry source identifiers into the designer and disputed details stay flagged', async () => {
  let calls = 0
  const first = turn.links![0],
    second = { title: 'Museum access', url: 'https://example.org/museum' }
  const r = await gather(
    {
      prompt: 'Museum film',
      context: 'Private content',
      history: [],
      research: { web: true, board: true, visuals: [] },
    },
    [],
    signal,
    () => {},
    async (req) => {
      if (++calls === 1) return { answer: 'Museum gate closed [W1]', links: [first] }
      assert.equal(req.context, '')
      assert.deepEqual(req.history, [])
      return { answer: 'CONFLICT | Museum gate stays open on Fridays [W1]', links: [second] }
    },
    true,
  )
  const t = { ...turn, ...r }
  assert.equal(t.checks![0].links[0].url, second.url)
  assert.deepEqual(JSON.parse(designInput(t, defaultDesign()).context).evidenceChecks[0].refs, ['W2'])
  const result = researchPlan({
    ...t,
    composition: JSON.stringify(spec([{ ...scene, body: 'Museum gate is closed.' }])),
  })
  assert.match(result.blockers.join(), /disputed/)
  assert.match(result.blockers.join(), /Conflict/)
  assert.equal(findings('SUPPORTED | Free [W9]', [first])[0].status, 'Unresolved')
})
test('new media searches can propose distinct approved scenes with no invented placeholder files', () => {
  const p = spec([scene, { ...scene, title: 'Rain on glass' }])
  const jobs = mediaJobs(p, ['Image'], 'Glassworks', turn)
  assert.equal(jobs.length, 2)
  assert.notEqual(jobs[0].query, jobs[1].query)
  assert.deepEqual(wireMedia(p, jobs, []).nodes, p.nodes)
  assert.deepEqual(mediaJobs(p, [], 'Glassworks', turn), [])
})
test('a related still is explicitly opted in and cannot become evidence of the requested lighting', async () => {
  const photo = {
    title: 'Blue Harbour',
    url: 'https://commons.wikimedia.org/wiki/File:Blue_Harbour.jpg',
    state: 'Photo loaded' as const,
  }
  const query = 'Blue Harbour sunrise'
  assert.equal(referenceOnly({ ...photo, title: 'Blue Harbour night' }, query), false)
  const p = spec([scene, { type: 'image', query, target: 'n0' }])
  const job = mediaJobs(p, ['Image'], 'Blue Harbour')[0]
  const finder = async () => ({ assets: [photo], issues: [] })
  assert.equal((await fillMedia(turn, [job], no, signal, finder)).assets.length, 0)
  const t = await fillMedia(turn, [{ ...job, contextual: true }], no, signal, finder)
  assert.equal(t.assets[0].contextual, true)
  const b = compile(t, p).board
  assert.ok(!b.cards.some((c) => c.meta?.frameReference))
})
test('Wikipedia fallback only uses public search and Commons previews, with credit', async () => {
  const old = globalThis.fetch
  let count = 0
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(init?.credentials, 'omit')
      assert.equal(init?.redirect, 'error')
      const u = new URL(String(url))
      assert.equal(u.hostname, ++count === 1 ? 'en.wikipedia.org' : 'commons.wikimedia.org')
      return Response.json({
        query: {
          pages: {
            1:
              count === 1
                ? { title: 'Blue Harbour', pageimage: 'Pier.jpg' }
                : {
                    title: 'File:Pier.jpg',
                    imageinfo: [
                      {
                        mime: 'image/jpeg',
                        thumburl:
                          'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pier.jpg/960px-Pier.jpg',
                        descriptionurl: 'https://commons.wikimedia.org/wiki/File:Pier.jpg',
                        extmetadata: {
                          Artist: { value: 'A. Author' },
                          ImageDescription: { value: 'Blue Harbour in daylight' },
                        },
                      },
                    ],
                  },
          },
        },
      })
    }
    assert.deepEqual(await articlePhotos('sk-private', signal), [])
    assert.equal((await articlePhotos('Blue Harbour', signal))[0].credit, 'A. Author')
    assert.equal(count, 2)
  } finally {
    globalThis.fetch = old
  }
})
test('source-heavy report preserves every citation on a compact shelf and reimports without collisions', () => {
  const links = Array.from({ length: 12 }, (_, i) => ({
    url: 'https://example.org/' + i,
    title: 'Record ' + i,
  }))
  const p = spec(
    Array.from({ length: 5 }, (_, i) => ({
      type: 'claim',
      title: 'Statement ' + i,
      refs: Array.from({ length: 6 }, (_, j) => 'W' + (1 + ((j + i * 2) % 12))),
    })),
  )
  const { board } = compile(
    { ...turn, links, answer: links.map((_, i) => '[W' + (i + 1) + ']').join(' ') },
    p,
  )
  const b = parse(JSON.parse(JSON.stringify(board)), 'test')
  const shelf = b.cards.find((c) => c.meta?.sourceShelf)!
  assert.equal(b.cards.filter((c) => c.groupId === shelf.id).length, 12)
  assert.equal(citationIndex(b.cards, b.edges).hidden.size, 30)
  for (const a of b.cards)
    for (const z of b.cards) if (a !== z && a.groupId === z.groupId) assert.ok(!overlap(a, z))
})
for (const [brief, nodes] of [
  [
    'Compare four materials for a chair',
    [
      {
        type: 'data',
        rows: [
          ['Bamboo', 5],
          ['Ash', 10],
        ],
      },
      { type: 'chart', target: 'n0' },
    ],
  ],
  [
    'Set the tone for a community theatre poster',
    [
      { type: 'palette', colors: ['#ef4455', '#123456'] },
      { type: 'reference', title: 'Linocut' },
      { type: 'image', query: 'Stage lights' },
    ],
  ],
  [
    '策划一场招聘会',
    [
      { type: 'timeline', body: '09:00 签到；11:00 讨论' },
      { type: 'task', items: ['预约场地'] },
    ],
  ],
  [
    'Plan a history lesson',
    [
      {
        type: 'timeline',
        events: [
          { date: '1800', title: 'Archive' },
          { date: '1920', title: 'New map' },
        ],
      },
      { type: 'question', title: 'Who drew it?' },
    ],
  ],
] as const)
  test('unrelated prompt round trip · ' + brief, async () => {
    const requests: ResearchInput[] = []
    const result = await designBoard(
      { ...turn, question: brief },
      {
        design: { ...defaultDesign(), mode: 'Director' },
        repair: true,
        targets: [],
        keywords: '',
        approve: no,
      },
      async (i) => {
        requests.push(i)
        return { answer: JSON.stringify(spec([...nodes])), links: [] }
      },
      signal,
      () => {},
    )
    assert.ok(requests.every((i) => i.prompt.length <= 4000 && i.context.length <= 60000))
    const plan = researchPlan(result)
    assert.equal(plan.composed, true)
    assert.deepEqual(plan.blockers, [])
    assert.equal(
      plan.pages[0].cards.some((c) => c.kind === 'scene'),
      false,
    )
  })

test('public publisher PDF inspection requires approval, verifies header, rejects HTML and never follows redirects', async () => {
  const pdf = { title: 'Blue Harbour report', url: 'https://example.org/water.pdf' }
  const draft = { ...turn, links: [pdf] }
  const jobs = mediaJobs(spec([{ type: 'note', refs: ['W1'] }]), ['PDF'], 'Blue Harbour', draft)
  assert.equal(jobs[0].page?.url, pdf.url)
  const old = globalThis.fetch
  let calls = 0
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(options?.redirect, 'error')
      assert.equal(options?.credentials, 'omit')
      assert.equal(url, pdf.url)
      calls++
      return new Response(calls === 1 ? '%PDF-1.5' : '<html>login</html>', {
        headers: { 'content-type': 'application/pdf' },
      })
    }
    const search = async () => ({ issues: [], assets: [{ ...pdf, state: 'PDF link' as const }] })
    const check = (inspect: boolean) => fillMedia(draft, [{ ...jobs[0], inspect }], no, signal, search)
    assert.equal((await check(false)).assets[0].state, 'PDF link')
    assert.equal(calls, 0)
    assert.equal((await check(true)).assets[0].state, 'PDF header checked')
    assert.equal((await check(true)).assets[0].state, 'PDF link')
  } finally {
    globalThis.fetch = old
  }
})
test('do not adjust locked cut times or fill a budget with guessed amounts', () => {
  assert.equal(paceDraft(spec([{ ...scene, locked: true }]), '22-second film'), undefined)
  const failure = run([{ type: 'data', title: 'Budget', body: 'Meals SGD 50–100' }], 'Budget SGD 100')
  assert.match(failure.defects.join(), /numeric/)
})
