import test from 'node:test'
import assert from 'node:assert/strict'
import { onePage, outlineLabels } from '../src/outline.ts'
import { researchPlan } from '../src/researchBoard.ts'
import { recordKey, resource } from '../src/researchSources.ts'
import { productionCue, type Finding } from '../src/editorial.ts'
import { fitScript } from '../src/scriptPass.ts'
import { pace } from '../src/production.ts'
import { emptyLibrary, plan, currentProject } from '../src/workspace.ts'
import { card, fresh } from '../src/model.ts'

const question =
  'A one page canvas for a seven minute video\n\nOpening - local case\n- Why?\nData:\n- Why?\nAn example:\nHow things changed\n* What can we do?\nNext steps\n- Who can help?'
const scenes = Array.from(
  { length: 6 },
  (_, i) =>
    '## 0' +
    i +
    ':00–0' +
    (i + 1) +
    ':00\n### Presenter\nThe case ' +
    i +
    ' [W1]\n### Evidence\nProof [W2]\n### Picture\nTIMING | pause=3 | guest=12 | demo=10\nZoom out.',
)
const links = ['a(b).pdf#page=1', 'a%28b%29.pdf#page=1', 'a(b).pdf#page=2'].map((u) => ({
  url: 'https://example.org/' + u,
  title: 'Report',
}))
const turn = {
  question,
  answer: '# Test\n' + scenes.join('\n') + '\n## Production desk\nCheck details [W3]',
  model: 'test',
  sources: [],
  page: 'Test',
  links,
}

test('layout request and outline preserve a starred question and skip nested prompts', () => {
  assert.ok(onePage(question) && onePage('single-page') && onePage('一页画布'))
  assert.ok(!onePage('avoid a one page layout'))
  assert.equal(outlineLabels(question).length, 6)
})
test('one page contains each scene, speaker, desk and distinct page anchors without overlap', () => {
  const result = researchPlan(turn)
  assert.equal(result.pages.length, 1)
  assert.equal(result.scenes, 6)
  const { cards, edges } = result.pages[0]
  const panels = cards.filter((c) => c.meta?.inlineScene)
  assert.deepEqual(
    panels.map((c) => c.title),
    outlineLabels(question),
  )
  assert.equal(cards.filter((c) => c.meta?.researchSource).length, 2)
  assert.equal(cards.filter((c) => c.meta?.inlineScript).length, 6)
  const groups = cards.filter((c) => c.kind === 'group')
  for (const [i, g] of groups.entries()) {
    for (const other of groups.slice(i + 1))
      assert.ok(
        g.x + g.w <= other.x ||
          other.x + other.w <= g.x ||
          g.y + g.h <= other.y ||
          other.y + other.h <= g.y,
      )
    for (const c of cards.filter((c) => c.groupId === g.id))
      assert.ok(c.x >= g.x && c.y >= g.y && c.x + c.w <= g.x + g.w && c.y + c.h <= g.y + g.h)
  }
  assert.ok(edges.length >= 17)
  assert.ok(researchPlan(turn, false).pages.length > 1)
})
test('deduplicate equivalent PDF paths but preserve anchors and escaped separators', () => {
  assert.equal(resource(links[0])?.key, resource(links[1])?.key)
  assert.notEqual(resource(links[0])?.key, resource(links[2])?.key)
  assert.equal(recordKey(links[0]), recordKey(links[2]))
  assert.notEqual(
    recordKey({ ...links[0], url: 'https://a.com/a%2Fb' }),
    recordKey({ ...links[0], url: 'https://a.com/a/b' }),
  )
})
test('neutral audience choices are local while advice, assertions and diagrams still go to review', () => {
  const q: Finding = {
    text: 'Approve or reject?',
    role: 'Presenter',
    refs: [],
    id: 'Q1',
    chapter: 1,
    status: 'Open',
    reason: '',
  }
  assert.ok(productionCue(q))
  assert.ok(!productionCue({ ...q, graphic: true }))
  assert.ok(!productionCue({ ...q, text: 'Approve or reject? Your bank guarantees a refund.' }))
})
test('desk take is promoted once, only at a matching clock, before claim checks', async () => {
  const draft =
    turn.answer +
    '\n### Running time\n**Timing correction for final recording:** Use these.\n**00:00–01:00**\nShorter. [W1]\n\n**01:00–02:00**\nUnknown. [W99]\n### Interview questions\nAsk an expert.'
  const result = await fitScript(draft, async () => {
    throw Error('unneeded')
  }, [])
  assert.equal(result.changes.length, 1)
  assert.match(result.answer, /### Presenter\nShorter\./)
  assert.doesNotMatch(result.answer, /Timing correction|Unknown\./)
  assert.match(result.answer, /Ask an expert/)
})
test('one fit request reserves live time, rejects overlong or unrelated changes and leaves warnings computable', async () => {
  const long = turn.answer.replace(/The case ([012])/g, '$1 ' + 'word '.repeat(90))
  let calls = 0
  const result = await fitScript(
    long,
    async (_name, _task, ctx, web) => {
      calls++
      assert.match(ctx, /S1 \| 35 seconds/)
      assert.equal(web, false)
      return 'S1 | Valid. [W1]\nS2 | Bad [W2]\nS3 | ' + 'long '.repeat(90) + ' [W1]\nS4 | Unasked [W1]'
    },
    [],
  )
  assert.equal(calls, 1)
  assert.equal(result.changes.length, 1)
  assert.equal(pace(result.answer)[1].over, 0)
  assert.ok(pace(result.answer)[2].over > 0)
})
test('only reuse a pristine starter page, never a populated page', async () => {
  const a = await plan(
    emptyLibrary(),
    { type: 'newProject', name: 'Draft', folderId: '' },
    async () => undefined,
  )
  const start = a.writes[0]
  for (const populated of [false, true]) {
    if (populated) start.cards.push(card({ title: 'Stay' }))
    const b = await plan(
      a.library,
      { type: 'researchPages', boards: [fresh('Film')], useStarter: true },
      async () => start,
    )
    assert.equal(currentProject(b.library).pages.length, populated ? 2 : 1)
    assert.equal(b.writes[0].id === start.id, !populated)
  }
})
