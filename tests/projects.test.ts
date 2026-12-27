import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, combine } from '../src/schema.ts'
import { fresh, tree, card } from '../src/model.ts'
import { exportFirstCut } from '../src/firstcut.ts'
import { exportTranscriber } from '../src/transcriber.ts'
import { localPlan, advance, steps } from '../src/workflow.ts'

const example = (app: string) =>
  parse(
    JSON.parse(
      readFileSync(new URL('../examples/Tokyo-after-dark.' + app + '.json', import.meta.url), 'utf8'),
    ),
    app + '.json',
  )

test('Transcriber demo to three bilingual quotes to First Cut shots, then a Transcriber Story', () => {
  const project = example('transcriber')
  assert.equal(project.cards.length, 19)
  const b = combine(fresh(), project, false)
  const prompt = 'Show only quotes in a table, export to First Cut'
  b.flow = {
    plan: localPlan(prompt),
    provider: 'Local rules',
    step: 0,
    ids: [],
    log: [],
    prompt,
    inputIds: [],
  }
  const review = advance(advance(advance(b)))
  const f = review.flow!
  assert.equal(steps(f)[f.step], 'review')
  const quotes = review.cards.filter((c) => f.ids.includes(c.id))
  assert.equal(quotes.length, 3)
  assert.ok(quotes.every((c) => c.kind === 'quote' && c.translation && c.start != null))
  const draft = exportFirstCut(quotes, 'Shots')
  const shots = parse(draft, 'shots.json').cards.filter((c) => c.kind === 'shot')
  assert.deepEqual(
    shots.map((c) => c.body),
    quotes.map((c) => c.body),
  )
  const story = exportTranscriber(shots, 'New story')
  assert.equal(story.format, 'transcriber-project')
  assert.ok(parse(story, 'story.json').cards.some((c) => c.body.includes(quotes[0].body)))
})

test('First Cut sample merges twice without ID collisions, preserves shot order and map branches', () => {
  const input = example('firstcut')
  const a = combine(fresh(), input, false)
  const b = combine(a, input, true)
  const ids = new Set(b.cards.map((c) => c.id))
  assert.equal(ids.size, 12)
  assert.equal(tree(b.cards, b.edges).children.size, 4)
  assert.equal(b.cards.filter((c) => c.media?.startsWith('data:image/')).length, 8)
  assert.ok(b.edges.length === 8 && b.edges.every((e) => ids.has(e.from) && ids.has(e.to)))
  assert.equal(b.id, a.id)
  assert.deepEqual(
    b.cards.slice(6).map((c) => c.title),
    a.cards.map((c) => c.title),
  )
})
test('Saved BlankSpace snapshots retain connections but never carry over download approvals or disk keys', () => {
  const a = card({ title: '主题', assetId: 'should-not-leak' }),
    b = card({ title: 'child', parentId: a.id })
  const raw = {
    ...fresh(),
    cards: [a, b],
    edges: [{ id: 'link', from: a.id, to: b.id, label: 'Supports' }],
    flow: {
      provider: 'Local rules',
      prompt: 'Table to CSV',
      plan: localPlan('Table to CSV'),
      ids: [a.id],
      step: 3,
      inputIds: [a.id],
      log: ['done'],
    },
  }
  const loaded = parse(JSON.parse(JSON.stringify(raw)), 'copy.json')
  assert.equal(loaded.flow?.step, 0)
  assert.equal(loaded.cards[0].assetId, undefined)
  assert.equal(loaded.edges[0].label, 'Supports')
  assert.equal(loaded.cards[1].parentId, a.id)
  assert.throws(() => parse({ ...raw, cards: [a, a] }, 'bad.json'))
  assert.throws(() => parse({ ...raw, cards: [a] }, 'bad.json'))
  assert.throws(() => parse({}, 'unrelated.json'))
})
