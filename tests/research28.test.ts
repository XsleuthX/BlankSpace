import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/schema'
import { researchBoard } from '../src/researchBoard'
import { exampleResearch } from '../src/researchExample'
import { canvasLayout, moving } from '../src/groups'
import { resource, coverage, sourceCard, youtubeStart } from '../src/researchSources'
import { addPhotos, readPhotos, findPhotos } from '../src/photoResearch'
import { gather, formats } from '../src/researchSearch'
import { researchAnswer, type ResearchInput } from '../src/personal.mjs'
const [page, pdf, image, video] = exampleResearch.links!
const link = (url: string) => ({ url, title: 'Source' })
const kind = (url: string) => resource(link(url))?.format
test('Treat individual YouTube videos as footage, including start times, never channels or lookalikes', () => {
  for (const url of [
    'https://youtu.be/SLvOSrw9jP4',
    'https://m.youtube.com/shorts/SLvOSrw9jP4',
    'https://youtube.com/embed/SLvOSrw9jP4',
    video.url,
  ])
    assert.equal(kind(url), 'YouTube')
  for (const url of [
    'https://youtube.com/watch?v=bad',
    'https://youtube.com/@channel',
    'https://youtube.com.evil.org/watch?v=SLvOSrw9jP4',
  ])
    assert.equal(kind(url), 'Web')
  assert.equal(youtubeStart(video.url + '&t=1h2m3s'), 3723)
  assert.equal(youtubeStart(video.url + '&start=41'), 41)
  assert.equal(youtubeStart(video.url + '&t=10%26evil'), 0)
  assert.equal(coverage([video, link('https://youtu.be/SLvOSrw9jP4')]).YouTube, 1)
})
test('Documents, PDF deep links and images use the right viewer with no arbitrary embed URL', () => {
  assert.equal(kind('https://example.org/paper.docx'), 'Document')
  assert.equal(kind('https://example.org/abc.PDF?download=1'), 'PDF')
  assert.equal(sourceCard(link('https://example.org/abc.pdf#page=24'), '').meta?.page, '24')
  assert.equal(kind('https://example.org/paper.html'), 'Web')
  assert.equal(kind('https://example.org/img.jpg?x=1'), 'Image')
  assert.equal(kind(image.url), 'Image')
  assert.equal(kind('https://localhost/file.jpg'), 'Web')
  assert.equal(kind('javascript:alert(1)'), undefined)
  assert.equal(kind('https://example.org@example.com/file.jpg'), undefined)
  assert.equal(resource({ ...page, preview: 'https://example.org/bad.jpg' })?.format, 'Web')
})
test('Sample makes five disjoint, movable groups with all members contained. Lock and fold apply to each group', () => {
  const b = researchBoard(exampleResearch)
  assert.doesNotThrow(() => parse(b, 'sample.json'))
  const groups = b.cards.filter((c) => c.kind === 'group')
  assert.equal(groups.length, 5)
  assert.equal(b.cards.length, 15)
  assert.deepEqual(b.cards[0].meta?.summary, { PDF: 1, Image: 1, Web: 1, Document: 0, YouTube: 1 })
  assert.equal(b.edges.length, 14)
  for (const g of groups) {
    const inside = b.cards.filter((c) => c.groupId === g.id)
    assert.ok(inside.length)
    for (const c of inside)
      assert.ok(c.x >= g.x && c.y >= g.y + 50 && c.x + c.w <= g.x + g.w && c.y + c.h <= g.y + g.h)
    for (const c of [b.cards[0], ...groups])
      if (c !== g)
        assert.ok(c.x >= g.x + g.w || c.x + c.w <= g.x || c.y >= g.y + g.h || c.y + c.h <= g.y)
    assert.equal(moving(b.cards, [g.id]).size, 1 + inside.length)
    const folded = b.cards.map((c) =>
      c === g ? { ...c, locked: true, meta: { ...c.meta, folded: true } } : c,
    )
    assert.equal(moving(folded, [inside[0].id]).size, 0)
    const layout = canvasLayout(folded, b.edges)
    assert.equal(layout.cards.length, b.cards.length - inside.length)
    assert.ok(layout.edges.some((e) => e.to === g.id))
  }
})
test('Repeated sources keep links to all findings and omit unused citations and fabricated links', () => {
  const b = researchBoard({
    ...exampleResearch,
    answer: '# Example\n## A\nClaim [W1] [W1]\n## B\n[Fake](https://fake.invalid) [W2] [S1]',
    sources: ['[S1] Transcript'],
    links: [page, link(page.url + '?utm_campaign=test'), video],
  })
  const refs = b.cards.filter((c) => c.meta?.researchSource)
  assert.equal(refs.length, 1)
  assert.equal(b.edges.filter((e) => e.to === refs[0].id).length, 2)
  assert.equal(b.cards.filter((c) => c.kind === 'reference').length, 1)
  assert.equal((b.cards[0].meta?.summary as any).YouTube, 0)
  assert.ok(!JSON.stringify(b).includes('fake.invalid'))
})
test('Provider annotations place citations after emoji and Chinese text. Generated markers have no authority', () => {
  const text = '🌳 河岸 [W9]。'
  const result = researchAnswer(
    {
      status: 'completed',
      output: [
        { type: 'web_search_call', status: 'completed' },
        {
          type: 'message',
          role: 'assistant',
          content: [
            {
              type: 'output_text',
              text,
              annotations: [{ type: 'url_citation', ...page, end_index: 4 }],
            },
          ],
        },
      ],
    },
    true,
  )
  assert.equal(result.answer, '🌳 河岸 [W1] (W9)。')
})
const input: ResearchInput = {
  prompt: 'Bishan Park',
  context: 'Private notes',
  history: [{ role: 'user', content: 'Private chat' }],
  research: { web: true, board: true, visuals: [] },
}
const req = () => new AbortController().signal
const noop = () => {}
test('Only missing formats trigger opted-in searches, without project content. Keep source numbers correct', async () => {
  let n = 0
  const result = await gather(input, [...formats], req(), noop, async (o) => {
    if (!n++) return { answer: 'Park [W1] report [W2]', links: [page, pdf] }
    assert.equal(o.context, '')
    assert.deepEqual(o.history, [])
    assert.deepEqual(o.research.visuals, [])
    assert.ok(!JSON.stringify(o).includes('Private'))
    return { answer: 'Skip website [W1]\nSpecific detail [W2]', links: [page, n === 2 ? image : video] }
  })
  assert.equal(n, 3)
  assert.deepEqual(result.links, [page, pdf, image, video])
  assert.match(result.answer, /Specific detail \[W4\]/)
  assert.deepEqual(result.issues, [])
})
test('A partial failure keeps the primary research and reports missing formats. Ignore unreferenced items', async () => {
  let n = 0
  const result = await gather(input, [...formats], req(), noop, async () => {
    if (++n === 2) throw Error('offline')
    return { answer: 'Only page [W1]', links: n === 1 ? [page] : [page, image, video] }
  })
  assert.deepEqual(result.links, [page])
  assert.equal(result.issues.length, 3)
})
test('No extra provider traffic unless requested for a live board', async () => {
  let n = 0
  for (const opts of [
    { web: false, board: true },
    { web: true, board: false },
    { web: true, board: true },
  ]) {
    await gather(
      { ...input, research: { ...opts, visuals: [] } },
      opts.board && opts.web ? [] : [...formats],
      req(),
      noop,
      async () => {
        n++
        return { answer: 'Park [W1]', links: [page] }
      },
    )
  }
  assert.equal(n, 3)
})
test('Cancellation between passes stops all subsequent searches', async () => {
  const c = new AbortController()
  let n = 0
  await assert.rejects(
    gather(input, [...formats], c.signal, noop, async () => {
      n++
      c.abort()
      return { answer: 'Park [W1]', links: [page] }
    }),
    /abort/i,
  )
  assert.equal(n, 1)
})
test('Photo selection preserves attribution and links to selected card, deduplicates photos and skips mature or invalid items', () => {
  const photo = {
    title: 'River',
    id: 'b855d175-ce37-4276-b943-7eaef68dd462',
    foreign_landing_url: 'https://example.com/river',
    creator: 'Photographer',
    license: 'by',
    license_version: '4.0',
    license_url: 'https://creativecommons.org/licenses/by/4.0/',
  }
  const photos = readPhotos({
    results: [
      null,
      { ...photo, mature: true },
      { ...photo, id: 'bad' },
      { ...photo, foreign_landing_url: 'javascript:void()' },
      photo,
      photo,
    ],
  })
  assert.equal(photos.length, 1)
  const b = researchBoard(exampleResearch),
    anchor = b.cards[2].id
  const { board, id } = addPhotos(b, 'River', photos, anchor)
  assert.ok(board.edges.some((e) => e.from === anchor && e.to === id))
  assert.equal(board.cards.at(-1)?.meta?.credit, photo.creator)
  assert.equal(board.cards.at(-1)?.meta?.licence, 'BY 4.0')
  assert.equal(board.cards.at(-1)?.meta?.sourcePage, photo.foreign_landing_url)
  assert.throws(() => addPhotos(board, 'River', photos), /already/)
  assert.doesNotThrow(() => parse(board, 'photos.json'))
})
test('Photo search rejects URL, address or key shaped queries before transmission', async () => {
  for (const q of ['https://private.example', 'email@example.com', 'sk-xxxxxxxxxxxx'])
    await assert.rejects(findPhotos(q, req()), /keywords/)
})
