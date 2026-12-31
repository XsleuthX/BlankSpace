import assert from 'node:assert/strict'
import test from 'node:test'
import { researchPlan, sections } from '../src/researchBoard'
import { emptyLibrary, plan } from '../src/workspace'
import { parseProject, exportProject } from '../src/projectFile'
import { briefPrompt, suggestBrief } from '../src/researchBrief'
import { gather } from '../src/researchSearch'
import type { ResearchInput } from '../src/personal.mjs'

const a = { title: 'Study', url: 'https://example.org/study' }
const b = { title: 'Correction', url: 'https://example.org/change' }
const seed = { question: 'A seven-minute video', model: 'test', page: 'Page 1', sources: [], links: [a] }
const answer = [
  '# Field report',
  ...Array.from(
    { length: 7 },
    (_, i) =>
      '## 0' +
      (i + 1) +
      ' — Chapter ' +
      i +
      '\n**0' +
      i +
      ':00–0' +
      (i + 1) +
      ':00 · 60 seconds**\n' +
      ['Setup', 'Data', 'Next'].map((h) => '### ' + h + '\n' + h + ' example ' + i + ' [W1]').join('\n'),
  ),
  '## 待核实\n最后一个问题？',
].join('\n')
const story = () => researchPlan({ ...seed, answer })
test('timed outlines keep every chapter, subheading and late question', () => {
  const p = story()
  assert.equal(p.scenes, 7)
  const scenes = p.pages[0].cards.filter((c) => c.meta?.researchScene)
  assert.equal(scenes.length, 7)
  assert.equal(scenes[6].end, 420)
  assert.equal(scenes[0].start, 0)
  assert.equal(p.pages.flatMap((x) => x.cards).filter((c) => c.meta?.researchDraft).length, 22)
  assert.ok(p.pages.at(-1)?.cards.some((c) => c.kind === 'question' && c.body.includes('最后一个问题')))
  for (const c of scenes)
    assert.ok(
      p.pages
        .find((x) => x.id === c.meta?.destinationId)
        ?.cards.some((k) => k.meta?.destinationId === p.pages[0].id),
    )
  for (const page of p.pages) {
    const ids = new Set(page.cards.map((c) => c.id))
    for (const e of page.edges) assert.ok(ids.has(e.from) && ids.has(e.to))
    for (const c of page.cards.filter((x) => x.groupId)) {
      const g = page.cards.find((k) => k.id === c.groupId)!
      assert.ok(c.x >= g.x && c.y >= g.y && c.x + c.w <= g.x + g.w && c.y + c.h <= g.y + g.h)
    }
  }
})
test('time in heading, table rows, unsupported references and discontinuities are visible', () => {
  const answer =
    '## 00:00–00:25 Intro\n| Item | Count |\n|---|---|\n| A | 55 [W1] |\n## 00:29–00:40 End\nFact [W9]'
  const p = researchPlan({ ...seed, answer })
  assert.equal(p.scenes, 2)
  assert.match(sections(answer).rows[0].body, /A +· +55/)
  assert.match(p.issues.join(' '), /gaps.*W9.*no direct citation/)
  assert.equal(p.links.length, 1)
})
test('long articles split across bounded pages without losing text', () => {
  const body = 'text '.repeat(1500) + 'last [W1]'
  const p = researchPlan({ ...seed, answer: '## Long article\n' + body })
  assert.ok(p.pages.length > 2)
  for (const b of p.pages) assert.ok(b.cards.filter((c) => c.kind === 'group').length <= 6)
  const text = p.pages
    .flatMap((b) => b.cards)
    .filter((c) => c.meta?.researchDraft)
    .map((c) => c.body)
    .join('')
  assert.equal(text.match(/text/g)?.length, 1500)
  assert.match(text, /last \[W1\]/)
})
test('one approval adds a complete set, keeping earlier pages and restoring links after renaming and reimport', async () => {
  const none = async () => undefined
  const old = await plan(emptyLibrary(), { type: 'newProject', name: 'Private', folderId: '' }, none)
  const p = story()
  const next = await plan(old.library, { type: 'researchPages', boards: p.pages }, none)
  assert.equal(old.library.projects[0].pages.length, 1)
  const project = next.library.projects[0]
  assert.equal(project.activePage, p.pages[0].id)
  assert.equal(next.writes.length, p.pages.length)
  assert.equal(next.removed.length, 0)
  await assert.rejects(
    () => plan(next.library, { type: 'researchPages', boards: p.pages }, none),
    /already in use/,
  )
  project.pages[2].name = project.pages[3].name = 'Same title'
  const file = await exportProject(
    project,
    async (id) => [...old.writes, ...next.writes].find((x) => x.id === id),
    async (cards) => cards,
  )
  const restored = parseProject(JSON.parse(JSON.stringify(file)))!
  const [map, detail] = restored.pages.slice(1).map((p) => p.board)
  assert.equal(map.cards.find((c) => c.meta?.researchScene)?.meta?.destinationId, detail.id)
  assert.equal(detail.cards.find((c) => c.meta?.researchTopic)?.meta?.destinationId, map.id)
})
test('assignment suggestions keep original language and accept a manual audience', () => {
  const brief = suggestBrief(seed.question)
  assert.match(brief.purpose, /seven-minute/)
  assert.match(suggestBrief('五分钟视频').purpose, /五分钟/)
  assert.match(briefPrompt('Topic', { ...brief, audience: 'Editors' }), /Editors/)
  assert.equal(briefPrompt('Topic'), 'Topic')
})
const query: ResearchInput = {
  prompt: 'Latest research',
  context: '',
  history: [],
  research: { web: true, board: true, visuals: [] },
}
const first = { answer: 'Original draft [W1]', links: [a] }
const signal = new AbortController().signal
test('the extra search is opt-in and maps independent citations without overwriting the first draft', async () => {
  const calls: ResearchInput[] = []
  const ask = async (input: ResearchInput) => {
    calls.push(input)
    return calls.length === 1 ? first : { answer: 'Correction [W1] confirms [W2]', links: [b, a] }
  }
  await gather(query, [], signal, () => {}, ask)
  assert.equal(calls.length, 1)
  calls.length = 0
  const res = await gather(query, [], signal, () => {}, ask, true)
  assert.equal(calls.length, 2)
  assert.match(calls[1].context, /Original draft/)
  assert.match(res.answer, /Correction \[W2\] confirms \[W1\]/)
  assert.deepEqual(res.links, [a, b])
})
test('history, private cards and snapshots exclude the draft from the second search', async () => {
  for (const input of [
    { ...query, context: 'private' },
    { ...query, history: [{ role: 'user' as const, content: 'private' }] },
    {
      ...query,
      research: { ...query.research, visuals: [{ name: 'private', data: 'private' }] as any },
    },
  ]) {
    const calls: ResearchInput[] = []
    const res = await gather(
      input,
      [],
      signal,
      () => {},
      async (q) => {
        calls.push(q)
        return calls.length === 1 ? first : { answer: 'Unmatched [W2]', links: [b] }
      },
      true,
    )
    assert.doesNotMatch(JSON.stringify(calls[1]), /private|Original draft/)
    assert.equal(res.answer, first.answer)
    assert.match(res.issues.join(''), /incomplete/)
  }
})
test('cancelling a second check prevents later asset requests', async () => {
  const ctl = new AbortController()
  let calls = 0
  await assert.rejects(
    () =>
      gather(
        query,
        ['PDF'],
        ctl.signal,
        () => {},
        async () => {
          if (++calls === 2) ctl.abort()
          return first
        },
        true,
      ),
    /abort/i,
  )
  assert.equal(calls, 2)
})
