import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  appendExchange,
  recentHistory,
  citedSources,
  noteBody,
  workflowDraft,
  type Exchange,
} from '../src/conversation'
import { buildContext } from '../src/researchContext'
import { card, fresh } from '../src/model'

const turn = (i: number): Exchange => ({
  question: 'Question ' + i,
  answer: 'Answer ' + i,
  model: 'Claude',
  page: 'Research',
  sources: [],
})
test('history uses the latest eight pairs in order with no page labels, credentials or model metadata', () => {
  let saved: Exchange[] = []
  for (let i = 1; i <= 50; i++) saved = appendExchange(saved, turn(i))
  assert.equal(saved.length, 40)
  assert.equal(saved[0].question, 'Question 11')
  assert.deepEqual(recentHistory(saved, false), [])
  const history = recentHistory(saved, true)
  assert.equal(history.length, 16)
  assert.deepEqual(history[0], { role: 'user', content: 'Question 43' })
  assert.deepEqual(history[15], { role: 'assistant', content: 'Answer 50' })
})
test('oversized memory retains the last user correction, trims by code point and stays within budget', () => {
  const correction = { ...turn(2), question: 'Recheck the claim!', answer: '🎥'.repeat(12000) }
  const history = recentHistory([turn(1), correction], true)
  assert.equal(history.length, 2)
  assert.equal(history[0].content, correction.question)
  assert.ok(history[1].content.endsWith('🎥…'))
  assert.ok(history[1].content.length + history[0].content.length <= 24000)
  assert.equal(recentHistory([turn(1), { ...turn(2), answer: 'a'.repeat(23985) }], true).length, 2)
  assert.ok(workflowDraft(correction).length <= 4000)
})
test('attribution follows the actual source snapshot and flags an invented marker', async () => {
  const board = fresh()
  board.cards = [
    card({ kind: 'quote', body: 'Evidence', title: 'Interview' }),
    card({ kind: 'note', title: 'Unused' }),
  ]
  const project = {
    name: 'Case',
    id: 'p',
    folderId: '',
    activePage: board.id,
    pages: [{ id: board.id, name: 'Act "1"', view: 'map' as const }],
    updated: 0,
    template: false,
  }
  const source = await buildContext('page', project, board, [], async () => undefined)
  const sources = citedSources('See [S1] [S1] [S99]', source.text)
  assert.deepEqual(sources, ['[S1] Interview · Act "1"', '[S99] Unmatched reference'])
  assert.match(noteBody({ ...turn(1), sources }), /Interview/)
  assert.doesNotMatch(noteBody({ ...turn(1), sources }), /Unused/)
})
test('session-only conversations remain scoped to each project, support clearing and are discarded on deletion', async () => {
  const { useTemporaryStorage, readConversation, saveConversation, writeChanges } =
    await import('../src/studioStore')
  useTemporaryStorage()
  await saveConversation('one', [turn(1)], [])
  await saveConversation('two', [turn(2)], [])
  assert.deepEqual(await readConversation('one'), [turn(1)])
  await saveConversation('one', [], [turn(1)])
  assert.deepEqual(await readConversation('one'), [])
  assert.deepEqual(await readConversation('two'), [turn(2)])
  await writeChanges({
    library: { projects: [], folders: [], activeProject: '', revision: 2 },
    writes: [],
    removed: [],
    copies: new Map(),
  })
  assert.deepEqual(await readConversation('two'), [])
})

test('an editable workflow draft can include three prior questions and the current correction', () => {
  const draft = workflowDraft(turn(5), [turn(1), turn(2), turn(3), turn(4)])
  assert.match(draft, /Question 5.*Question 2.*Question 4.*Answer 5/s)
  assert.doesNotMatch(draft, /Question 1|Answer 2/)
  assert.doesNotMatch(workflowDraft(turn(5)), /Question 4/)
})
