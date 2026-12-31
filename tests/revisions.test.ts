import test from 'node:test'
import assert from 'node:assert/strict'
import { changedLines, resolveRevision, revisionInput, saveRevision } from '../src/revisions'
import { cutChanges } from '../src/ChangeList'
import { readBatch, analyse, proposal, storyIntent, validateCuts } from '../src/assembly'
import type { Exchange } from '../src/conversation'

const original: Exchange = {
  question: 'Urban transport',
  model: 'demo',
  page: 'Draft',
  answer: 'Notes [S1] [W1] [V1]\nUnchanged',
  links: [{ title: 'Old', url: 'https://example.com/a' }],
  sources: ['[S1] Interview', '[V1] Platform'],
}
const next: Exchange = {
  question: 'Contrast viewpoints',
  model: 'demo',
  page: 'Draft',
  answer: 'Old [PS1] [PW1] [PV1]\nNew [S1] [W1] [V1]\nUnchanged',
  links: [{ title: 'New', url: 'https://example.com/b' }],
  sources: [],
}
test('select one result without conversation memory and scope the original citations', () => {
  const req = revisionInput(original, 'Keep the quote', '')
  assert.deepEqual(req.history, [])
  assert.ok(
    req.context.includes('[PW1]') && req.context.includes('[PS1]') && req.context.includes('[PV1]'),
  )
  assert.ok(!req.context.includes(original.links![0].url))
  assert.throws(() => revisionInput(original, 'edit', 'a'.repeat(60000)))
})
test('old and new web, card and visual references retain the right evidence after merging', () => {
  const draft = resolveRevision(original, next, 'Page "Draft" · cards\n[S1] note {"title":"Engineer"}', [
    '[V1] Train',
  ])
  assert.equal(draft.answer, 'Old [S1] [W1] [V1]\nNew [S2] [W2] [V2]\nUnchanged')
  assert.deepEqual(draft.links, [...original.links!, ...next.links!])
  assert.deepEqual(draft.sources, [
    '[S1] Interview',
    '[V1] Platform',
    '[S2] Engineer · Draft',
    '[V2] Train',
  ])
  assert.deepEqual(
    changedLines(draft, original).map((l) => l.changed),
    [true, true, false],
  )
  assert.equal(changedLines(original, { ...original, links: next.links })[0].changed, true)
})
test('unknown old and new citations are rejected, even when guessed from card numbers', () => {
  for (const answer of ['[PW0]', '[PW2]', '[S7]', '[PV2]', '[V1]', '[W4]', '[PS2]'])
    assert.throws(() => resolveRevision(original, { ...next, answer }, '', []), /unknown citation/)
})
test('approval counts saved versions, retains an older selected result and rejects missing originals', () => {
  const turns = [original, ...Array(39).fill(next)]
  const saved = saveRevision(turns, original, { ...next, revision: 5 })
  assert.equal(saved.length, 40)
  assert.equal(saved[0], original)
  assert.equal(saved.at(-1)?.revision, 2)
  assert.throws(() => saveRevision([], original, next))
  assert.equal(original.revision, undefined)
})
const line = (i: number) => ({ id: 'l' + i, text: 'Line ' + i, start: i, end: i + 1, speaker: 'A' })
const pick = { source: 1, start: 1, end: 2, title: 'Intro', why: 'First hand' }
const second = { ...pick, start: 3, end: 3, title: 'Response' }
const raw = {
  title: 'Secret name',
  grant: 'secret',
  project: 'p',
  tab: 'tab',
  revision: 0,
  first: 1,
  track: 'A',
  existing: [pick, second],
  sources: [{ asset: 'a', label: 'file.mov', lines: [line(0), line(1), line(2)] }],
}
const batch = readBatch(raw)
test('reopening a Story requires valid non-empty cuts and a bounded target', () => {
  for (const bad of [
    { first: -1 },
    { existing: [] },
    { existing: [pick, pick] },
    { existing: [{ ...pick, body: 'fabrication' }] },
  ])
    assert.throws(() => readBatch({ ...raw, ...bad }))
  assert.ok(storyIntent('Revise my Story Assembly'))
  assert.ok(storyIntent('帮我修改这段同期声'))
  const message = proposal(batch, batch.existing!)
  assert.equal(message.revise, true)
  assert.ok(!JSON.stringify(message).includes('Line'))
})
test('compare trims, removals, metadata edits and moves separately', () => {
  const before = batch.existing!
  assert.equal(cutChanges(before, before).unchanged, true)
  const diff = cutChanges(
    before,
    validateCuts(batch, [
      { ...second, title: 'Revised' },
      { ...pick, start: 2 },
    ]),
  )
  assert.deepEqual(diff.moved, ['2 → 1'])
  assert.deepEqual(diff.edited, [1])
  assert.equal(diff.trimmed.length, 1)
  assert.deepEqual(diff.removed, [])
  assert.deepEqual(cutChanges(before, before.slice(0, 1)).removed, [2])
})
test('follow-up sends current sequence plus limited instructions, omits project and file identifiers', async () => {
  const result = await analyse(
    batch,
    'Trim opening',
    'gpt-6.2-sol',
    new AbortController().signal,
    () => {},
    async (req: any) => {
      const input = JSON.parse(req.input)
      assert.equal(input.current[0].text, 'Line 0\nLine 1')
      assert.equal(input.current[1].title, 'Response')
      assert.equal(input.earlierBriefs.length, 4)
      assert.doesNotMatch(req.input, /secret|file\.mov|Secret name/)
      return {
        status: 'completed',
        output: [
          {
            type: 'message',
            content: [
              { type: 'output_text', text: JSON.stringify({ clips: [{ ...pick, end: 1 }, second] }) },
            ],
          },
        ],
      }
    },
    batch.existing,
    ['A', 'B', 'C', 'D', 'E'],
  )
  assert.equal(result[0].text, 'Line 0')
  assert.equal(batch.existing![0].end, 2)
})
