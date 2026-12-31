import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyse,
  batches,
  extract,
  models,
  proposal,
  readBatch,
  storyIntent,
  validateCuts,
  type ModelId,
} from '../src/assembly'
const line = { id: 'secret-id', text: '我们走了。', start: 0, end: 1, speaker: 'S1' }
const source = {
  asset: 'private-asset',
  label: 'private filename',
  lines: [line, { ...line, id: 'secret-2', start: 1, end: 3, text: 'We returned.' }],
}
const input = {
  project: 'hidden-project',
  grant: 'secret-grant',
  title: 'secret-title',
  track: 'B',
  tab: 'secret-tab',
  revision: 2,
  sources: [source, { ...source, asset: 'second' }],
}
const batch = readBatch(input)
const pick = { source: 1, start: 1, end: 2, title: 'Return', why: 'Immediate contrast' }
const respond = (clips: unknown) => ({
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ clips }) }] }],
})
const signal = new AbortController().signal
const noop = () => {}
test('English and Chinese editing prompts route to review while ordinary questions and file workflows stay in place', () => {
  for (const s of [
    'Compare interviews and choose the best sound bites',
    'Create a Story Assembly',
    '从三个采访里挑金句',
    '挑选同期声',
    '请帮我整理成Story Assembly',
  ])
    assert.ok(storyIntent(s), s)
  for (const s of [
    'What is Story Assembly?',
    'How can I choose soundbites?',
    'Import Transcriber and export to First Cut',
    'Review interviews for key claims',
  ])
    assert.ok(!storyIntent(s), s)
})
test('allowlists transcript fields and rejects ambiguous sources, invalid times and payloads', () => {
  assert.deepEqual(
    readBatch({ ...input, key: 'hidden', sources: [{ ...source, token: 'secret' }] }).sources,
    [source],
  )
  for (const sources of [
    [],
    [source, source],
    [{ ...source, lines: [line, line] }],
    Array.from({ length: 9 }, (_, i) => ({ ...source, asset: 'a' + i })),
    ...[{ start: -1 }, { end: 0 }, { text: ' ' }, { text: 'a'.repeat(8001) }, { id: '?' }].map((l) => [
      { ...source, lines: [{ ...line, ...l }] },
    ]),
  ])
    assert.throws(() => readBatch({ ...input, sources }))
})
test('source words, timecodes and order are fixed, proposal excludes quote bodies', () => {
  const clips = validateCuts(batch, [{ ...pick, source: 2 }, pick])
  assert.equal(clips[0].text, '我们走了。\nWe returned.')
  assert.deepEqual([clips[0].sin, clips[0].sout], [0, 3])
  assert.deepEqual(proposal(batch, clips), {
    mode: 'proposal',
    project: input.project,
    grant: input.grant,
    tab: input.tab,
    picks: [{ ...pick, source: 2 }, pick],
  })
})
test('fabrication, bad ranges, duplicates, overlapping times and oversized plans are refused', () => {
  for (const c of [
    { source: 0 },
    { source: 3 },
    { start: 0 },
    { end: 1.2 },
    { end: 3 },
    { start: 2, end: 1 },
    { text: 'invented' },
    { why: '' },
    { title: ' '.repeat(3) },
  ])
    assert.throws(() => validateCuts(batch, [{ ...pick, ...c }]))
  assert.throws(() => validateCuts(batch, [pick, pick]))
  assert.throws(() => validateCuts(batch, Array(37).fill(pick)))
  const edited = structuredClone(batch)
  edited.sources[0].lines[1].start = 0.5
  assert.throws(() =>
    validateCuts(edited, [
      { ...pick, end: 1 },
      { ...pick, start: 2 },
    ]),
  )
})
test('all model choices send only numbered evidence with storage disabled and strict output schema', async () => {
  for (const model of Object.keys(models) as ModelId[]) {
    const result = await analyse(batch, 'Choose a return', model, signal, noop, async (req: any) => {
      assert.equal(req.model, model)
      assert.equal(req.store, false)
      assert.equal(req.text.format.strict, true)
      assert.doesNotMatch(req.input, /secret|hidden|private/)
      assert.equal(JSON.parse(req.input).rows.length, 4)
      return respond([pick])
    })
    assert.equal(result[0].sout, 3)
  }
})
test('incomplete responses, refusal, absence of evidence and abort never yield a proposal', async () => {
  for (const res of [
    null,
    { ...respond([pick]), status: 'incomplete' },
    { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] },
  ])
    assert.throws(() => extract(res))
  await assert.rejects(
    analyse(batch, 'Try', 'gpt-6.2-sol', signal, noop, async () => respond([])),
    /No suitable/,
  )
  const ctrl = new AbortController()
  await assert.rejects(
    analyse(batch, 'Try', 'gpt-6.2-sol', ctrl.signal, noop, async () => {
      ctrl.abort()
      return respond([pick])
    }),
    /abort/i,
  )
  await assert.rejects(
    analyse(batch, 'Try', 'unknown' as ModelId, signal, noop, async () => respond([pick])),
    /choose/,
  )
})
test('long multilingual interviews use every cue once and only exact shortlisted ranges reach the final sequence', async () => {
  const lines = Array.from({ length: 100 }, (_, i) => ({
    ...line,
    id: 'l' + i,
    start: i,
    end: i + 1,
    text: '中'.repeat(700),
  }))
  const long = readBatch({ ...input, sources: [{ ...source, lines }] })
  const chunks = batches(long)
  assert.equal(chunks.length, 2)
  assert.deepEqual(
    chunks.flat().map((r) => r[1]),
    lines.map((_, i) => i + 1),
  )
  const run = (invent: boolean) =>
    analyse(long, 'Select', 'gpt-6-luna', signal, noop, async (req: any) => {
      const { rows, options } = JSON.parse(req.input)
      if (rows) return respond([{ ...pick, start: rows[0][1], end: rows[0][1] }])
      assert.equal(options.length, 2)
      return respond([{ ...pick, start: 1, end: invent ? 2 : 1 }])
    })
  assert.equal((await run(false)).length, 1)
  await assert.rejects(run(true), /invalid/)
  await assert.rejects(
    analyse(long, 'Select', 'gpt-6-luna', signal, noop, async () =>
      respond([{ ...pick, start: 100, end: 100 }]),
    ),
    /invalid/,
  )
})
