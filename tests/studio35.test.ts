import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, type Board } from '../src/model'
import {
  plan,
  currentProject,
  emptyLibrary,
  reconcile as reload,
  type WorkspaceAction,
} from '../src/workspace'
import {
  chartFromFrame,
  parseGrid,
  toCSV,
  parsed,
  creativeDefaults,
  dataFor,
  formats,
  quantize,
  colourHex,
  rgb,
  fromHSL,
  hsl,
  researchData,
} from '../src/creative'
import { pace } from '../src/production'
import { assess, claimsFor, productionCue } from '../src/editorial'
import { reconcile } from '../src/reconcile'
import { recordKey } from '../src/researchSources'
import type { Exchange } from '../src/conversation'
import { attachedFields } from '../src/capture'
const pair = () => {
  const a = fresh('Story map'),
    b = fresh('Evidence')
  a.cards = [card({ meta: { researchTopic: 0, destinationId: b.id } })]
  b.cards = [card({ meta: { researchRoot: true, destinationId: a.id } })]
  return [a, b]
}
async function studio() {
  const db = new Map<string, Board>()
  let l = emptyLibrary()
  const act = async (a: WorkspaceAction) => {
    const result = await plan(l, a, async (id) => db.get(id))
    l = result.library
    for (const b of result.writes) db.set(b.id, b)
    for (const k of result.removed) db.delete(k)
    return result
  }
  await act({ type: 'newProject', name: 'Film', folderId: '' })
  return {
    db,
    act,
    get p() {
      return currentProject(l)
    },
    get l() {
      return l
    },
  }
}
test('New revision gets its own folder sibling and approved thread. Replacement and recovery leave manual pages alone', async () => {
  const s = await studio(),
    original = s.p.id
  const boards = pair(),
    ids = boards.map((x) => x.id)
  await s.act({ type: 'researchPages', boards, result: 'one' })
  const history = [{ answer: 'First' }, { answer: 'Second' }] as Exchange[]
  const change = await s.act({
    type: 'researchPages',
    destination: 'new',
    boards: pair(),
    result: 'two',
    history,
  })
  assert.equal(s.p.pages.length, 2)
  assert.equal(s.p.parentProject, original)
  assert.equal(s.p.folderId, s.l.projects[1].folderId)
  assert.deepEqual(change.chat, { id: s.p.id, turns: history })
  await s.act({ type: 'open', id: original })
  assert.deepEqual(
    s.p.pages.slice(1).map((x) => x.id),
    ids,
  )
  await assert.rejects(
    s.act({ type: 'researchPages', destination: 'replace', boards: pair(), parent: 'wrong' }),
  )
  await s.act({
    type: 'researchPages',
    destination: 'replace',
    boards: pair(),
    parent: 'one',
    result: 'new',
  })
  assert.equal(s.p.pages.length, 3)
  assert.deepEqual(
    s.p.trash?.map((x) => x.id),
    ids,
  )
  await s.act({ type: 'batch', op: 'restore', ids })
  assert.equal(s.p.pages.length, 5)
})
test('Portable research sets use actual map links. Copy remaps internal links and move preserves IDs', async () => {
  const s = await studio(),
    boards = [...pair(), ...pair()],
    ids = boards.slice(0, 2).map((b) => b.id)
  await s.act({
    type: 'importProject',
    pages: boards.map((board) => ({ board, view: 'canvas' })),
    active: 0,
    name: 'Legacy',
  })
  assert.ok(s.p.pages[0].run)
  assert.notEqual(s.p.pages[0].run, s.p.pages[2].run)
  await assert.rejects(
    s.act({ type: 'batch', op: 'move', ids: ids.slice(1), name: 'Missing' }),
    /linked/,
  )
  await s.act({ type: 'batch', op: 'copy', ids })
  assert.equal(s.db.get(s.p.pages[4].id)?.cards[0].meta?.destinationId, s.p.pages[5].id)
  await s.act({ type: 'batch', op: 'move', ids, name: 'New' })
  assert.deepEqual(
    s.p.pages.map((t) => t.id),
    ids,
  )
  assert.equal(s.l.projects[1].pages.length, 4)
})
test('Clear and restore retains connections and never overwrites new work or resurrects trash as projects', async () => {
  const s = await studio(),
    boards = pair(),
    ids = boards.map((x) => x.id)
  await s.act({ type: 'researchPages', boards })
  await s.act({ type: 'batch', op: 'clear', ids })
  assert.equal(s.db.get(ids[0])?.cards.length, 0)
  const records = [...s.db].map(([id, b]) => ({
    id,
    title: b.title,
    count: b.cards.length,
    updated: b.updated,
  }))
  assert.equal(reload(s.l, records).projects.length, 1)
  await s.act({ type: 'batch', op: 'restore', ids: s.p.trash!.map((t) => t.id) })
  assert.equal(s.db.get(ids[1])?.cards[0].meta?.destinationId, ids[0])
  await s.act({ type: 'batch', op: 'clear', ids: [ids[0]] })
  s.db.get(ids[0])!.cards = [card({ title: 'New work' })]
  await s.act({ type: 'batch', op: 'restore', ids: s.p.trash!.map((t) => t.id) })
  assert.equal(s.db.get(ids[0])?.cards[0].title, 'New work')
  assert.equal(s.p.pages.length, 4)
  await s.act({ type: 'batch', op: 'delete', ids: s.p.pages.map((t) => t.id) })
  assert.equal(s.p.pages.length, 1)
  assert.ok(s.db.has(s.p.activePage))
})
test('Color conversions, transparent pixel exclusion, wired palette and live data priority', () => {
  assert.equal(colourHex(rgb('#22aa44')), '#22aa44')
  assert.equal(fromHSL(hsl('#00ff00')), '#00ff00')
  assert.deepEqual(
    quantize(new Uint8ClampedArray([1, 2, 3, 0, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 255])),
    ['#ff0000', '#000000'],
  )
  const data = card({ kind: 'data', body: 'Category,Total\nA,7' })
  assert.deepEqual(
    dataFor(card({ kind: 'chart' }), [data, card({ kind: 'palette', body: '#abcdef' })]),
    { data, paint: ['#abcdef'] },
  )
})
test('All chart types accept suitable input. Reject malformed CSV, non-numeric series, cycles and negative proportions', () => {
  const rows = [
    ['Heading', 'Value'],
    ['A "quote",\nrow', '8'],
  ]
  assert.deepEqual(parseGrid(toCSV(rows)), rows)
  assert.deepEqual(parseGrid('A\tB\r\n1\t2\r\n'), [
    ['A', 'B'],
    ['1', '2'],
  ])
  for (const k of formats)
    assert.ok(
      parsed(
        parseGrid(
          k === 'Scatter'
            ? 'X,Y\n1,2'
            : k === 'Sankey'
              ? 'A,B,V\nx,y,4'
              : creativeDefaults('chart').body!,
        ),
        k,
      ).length,
    )
  for (const bad of ['', 'X,Y\n1', 'X,Y\n2,"3', 'A,B\n' + 'a,2\n'.repeat(201)])
    assert.throws(() => parseGrid(bad))
  assert.throws(() => parsed(parseGrid('X,Y\n1,NaN'), 'Bar'))
  assert.throws(() => parsed(parseGrid('X,Y\n1,-3'), 'Pie'))
  assert.throws(() => parsed(parseGrid('X,Y,Z\na,b,5\nb,a,6'), 'Sankey'))
})
test('Data proposals require valid citation markers, numbers and web links. Upload clears AI attribution', () => {
  const links = [{ url: 'https://example.org/data' }]
  assert.equal(researchData('2019 | 1,234 | [W1]', links).body, 'Label,Value\n2019,1234')
  for (const bad of [
    '2018 | 3 | [W1]\n2019 | 8 | none',
    '2019 | 1,23 | [W1]',
    '2019 | 100 | [W2]',
    '2019 | 10 | none',
  ])
    assert.throws(() => researchData(bad, links))
  assert.throws(() => researchData('2019 | 10 | [W1]', [{ url: 'javascript:test()' }]))
  assert.equal(
    attachedFields(
      card({ kind: 'image', meta: { provenance: 'AI Generated' } }),
      card({ mediaType: 'image' }),
    ).meta?.provenance,
    undefined,
  )
})
const h = '# Film\n## 00:00–01:00 First\n### Presenter\n'
const pdf = (hash = '') => ({ title: 'Record', url: 'https://example.org/doc.pdf' + hash })
test('An explicit split overrides guest keywords and stays out of the claim queue', () => {
  const text = h + 'Guest introduction.\n### Picture\nTIMING | pause=4 | guest=18 | demo=9'
  const p = Object.values(pace(text))[0]
  assert.deepEqual([p.voice, p.answer, p.demo, p.pause], [29, 18, 9, 4])
  assert.ok(claimsFor(text).every((x) => !x.text.includes('TIMING')))
  const legacy = Object.values(
    pace(h + 'First.\n### Picture\nINTERVIEW — 17 seconds\nDEMONSTRATION: 8s'),
  )[0]
  assert.equal(legacy.live, 25)
})
test('Bounded questions and simple props are cues. Loaded claims remain in verification', () => {
  const q = claimsFor(h + 'What would you do?')[0]
  assert.ok(productionCue(q))
  assert.ok(!productionCue({ ...q, text: 'What would you do if this company lost 50 million records?' }))
  assert.ok(productionCue({ ...q, role: 'Picture', text: 'PROP | fictional receipt' }))
  assert.ok(!productionCue({ ...q, role: 'Picture', text: 'PROP | Losses increased by 4%' }))
})
test('Partial page contradiction flagged. Generic and pinned references resolve to the consistent page only', () => {
  const links = [pdf(), pdf('#page=2')]
  const check = (s: string) => assess(claimsFor(h + 'Traffic rose. [W1] [W2]'), 'Q1 | ' + s, links)[0]
  assert.ok(check('PARTIAL | Page 10 reports a change. [W1]').pageIssue)
  assert.equal(check('MATCH | Page 2 reports a change. [W1] [W2]').status, 'Match')
  assert.equal(check('MATCH | Page 10 reports a change. [W1] [W2]').status, 'Partial')
})
test('Reuse only a recent exact historical statement with a rediscovered pinned record', async () => {
  const text = h + 'In 2017 the market opened. [W1]',
    link = pdf('#page=2')
  const reason = 'Q1 | MATCH | Page 2 confirms the date. [W1]'
  const r = await reconcile(text, {}, [link], async () => reason, [], false)
  assert.ok(r.findings[0].checkedAt)
  const prior = { links: [link], agent: { findings: r.findings } } as Exchange
  const again = async (t: string, found = true) =>
    reconcile(t, {}, [link], async () => reason, [], false, {
      prior,
      fresh: new Set(found ? [recordKey(link)] : []),
      remaining: () => 2,
    })
  assert.ok((await again(text)).findings[0].reused)
  assert.ok(!(await again(text, false)).findings[0].reused)
  assert.ok(!(await again(text.replace('2017', '2018'))).findings[0].reused)
  r.findings[0].checkedAt = Date.now() - 2000000
  assert.ok(!(await again(text)).findings[0].reused)
})
test('18 changed citations are rechecked in two parallel groups only when budget permits', async () => {
  for (const left of [1, 2]) {
    const text =
      h + Array.from({ length: 18 }, (_, i) => 'The town opened facility ' + i + '. [W1]').join('\n\n')
    const groups: number[] = []
    const r = await reconcile(
      text,
      {},
      [pdf(), pdf('#page=2')],
      async (name, _, ctx) => {
        const ids = [...ctx.matchAll(/^(Q\d+) \|/gm)].map((m) => m[1])
        if (name.startsWith('Recheck')) groups.push(ids.length)
        return ids.map((q) => q + ' | MATCH | Page 2 confirms the date. [W2]').join('\n')
      },
      [],
      false,
      { remaining: () => left, fresh: new Set() },
    )
    assert.equal(r.findings.length, 18)
    assert.deepEqual(groups, left === 1 ? [18] : [9, 9])
  }
})

test('An approved BAR graphic yields an editable copy with a source and recheck flag', () => {
  const scene = card({
    meta: {
      frameData: { type: 'BAR', caption: 'Arrivals', labels: ['Q1', 'Q2'], values: [8, 19] },
      frameSources: '[W1](https://example.org/data)',
    },
  })
  const chart = chartFromFrame(scene)
  assert.equal(chart?.body, 'Category,Value\nQ1,8\nQ2,19')
  assert.deepEqual(chart?.meta?.rowSources, ['https://example.org/data', 'https://example.org/data'])
  assert.equal(chartFromFrame(card({ meta: { frameData: { type: 'FLOW' } } })), undefined)
})
