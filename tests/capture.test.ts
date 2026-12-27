import { test } from 'node:test'
import assert from 'node:assert/strict'
import { card, kinds } from '../src/model'
import { newsroom } from '../src/newsroom'
import {
  borrowedMedia,
  attachedFields,
  documentQuote,
  initialContent,
  suggestKind,
  linkFields,
  localDay,
  fileKind,
} from '../src/capture'
import { pageAt, pageOffsets, translateScroll, bitmapScale, boundedPage } from '../src/pdfLayout'

test('One working story includes all 17 card kinds and no dangling references', () => {
  const { cards, edges } = newsroom()
  assert.deepEqual(new Set(cards.map((c) => c.kind)), new Set(kinds))
  const ids = new Set(cards.map((c) => c.id))
  for (const e of edges) assert.ok(ids.has(e.from) && ids.has(e.to))
  for (const c of cards)
    for (const id of [c.groupId, c.parentId, c.meta?.sourceId]) if (id) assert.ok(ids.has(String(id)))
})
test('All kinds start empty. Capture a single bilingual SRT cue with millisecond precision', () => {
  for (const kind of kinds) assert.deepEqual(initialContent(kind, '   '), {})
  const cue = '54\r\n00:00:01,200 --> 00:00:03,800\r\n末班车开走了。\r\nThe train left.'
  assert.equal(suggestKind(cue), 'quote')
  assert.deepEqual(initialContent('quote', cue), {
    start: 1.2,
    end: 3.8,
    body: '末班车开走了。\nThe train left.',
  })
  for (const t of [cue + '\n' + cue, '00:03 --> 00:01\nNo', '23:58 is the time.'])
    assert.equal(suggestKind(t), 'note')
})
test('Capture a checklist without duplicating ticks or bullets', () => {
  const raw = '- [x] Shoot\n* [ ] Review\n3. Translate'
  assert.equal(suggestKind(raw), 'task')
  assert.deepEqual(initialContent('task', raw), {
    body: '[x] Shoot\n[ ] Review\n[ ] Translate',
    done: false,
  })
  assert.equal(initialContent('task', '[X] Shoot\n[X] Deliver').done, true)
})
test('URLs prefer safe direct attachments, retain title on relinking and add access dates', () => {
  const pdf = 'https://news.example.org/a%20b.PDF?file=track'
  assert.equal(suggestKind(pdf), 'pdf')
  assert.deepEqual(initialContent('pdf', pdf), { url: pdf, title: 'a b.PDF', mediaType: 'pdf' })
  const url = 'https://www.example.org/article'
  assert.equal(suggestKind(url), 'source')
  assert.equal(linkFields('source', url).meta?.accessedOn, localDay())
  assert.equal(linkFields('source', url, card({ title: 'Byline' })).title, 'Byline')
  assert.equal(suggestKind('javascript:alert(1)'), 'note')
  assert.equal(fileKind({ name: 'demo.WebM', type: '' }), 'video')
})
test('Video excerpts share the original. Late attachment preserves typed information', () => {
  const c = card({ kind: 'quote', title: 'Interview', body: 'Quote body', meta: { notes: 'Private' } })
  const take = card({
    kind: 'video',
    assetId: 'take',
    mediaType: 'video',
    title: 'take.webm',
    meta: { duration: 8 },
  })
  const p = borrowedMedia(c, take)
  assert.equal(p.assetId, 'take')
  assert.equal(p.meta?.sourceId, take.id)
  assert.equal(p.meta?.notes, 'Private')
  const next = { ...c, ...attachedFields(c, take) }
  assert.equal(next.assetId, 'take')
  assert.equal(next.title, c.title)
  assert.equal(next.body, c.body)
  assert.equal(next.meta?.duration, 8)
})
test('Extracted quotes retain a file, page and a path back to source', () => {
  const doc = card({ kind: 'pdf', title: 'Field notes', url: 'https://example.org/notes.pdf' })
  const p = documentQuote(doc, 'Caption notes', 2)
  assert.equal(p.meta?.sourceId, doc.id)
  assert.equal(p.title, 'Field notes · p. 2')
  assert.equal(p.body, 'Caption notes')
  assert.equal(p.meta?.page, 2)
  assert.equal(p.url, doc.url)
})
test('PDF zoom and resize keep the same point on a mixed-size document', () => {
  const ratios = new Map([
    [1, 1.4],
    [2, 0.5],
    [3, 1],
  ])
  const from = pageOffsets(3, 200, ratios),
    to = pageOffsets(3, 400, ratios)
  assert.deepEqual(from, [0, 290, 400, 610])
  assert.equal(pageAt(from, 345), 2)
  assert.equal(translateScroll(from, to, 345), 675)
  assert.equal(pageAt(to, 675), 2)
  assert.equal(pageAt(from, 400), 3)
  assert.equal(boundedPage(-5, 6), 1)
  assert.equal(boundedPage(1e6, 6), 6)
  assert.ok(bitmapScale(3000, 4000, 3) ** 2 * 12000000 <= 4000001)
})
