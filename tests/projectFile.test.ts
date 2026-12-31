import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, card, type Card } from '../src/model'
import { exportProject, parseProject, restoreFiles } from '../src/projectFile'
import { parse } from '../src/schema'
import { plan, emptyLibrary, currentProject } from '../src/workspace'
import { newsroom } from '../src/newsroom'
import { localPlan } from '../src/workflow'

const media = 'data:image/png;base64,ZmFrZQ=='
const identity = async (cards: Card[]) => cards
async function fixture() {
  const a = newsroom()
  const b = fresh('Interviews')
  b.cards = [
    card({ kind: 'image', mediaType: 'image', media, meta: { textColor: '#663311' }, color: '#aa2233' }),
    card({ kind: 'shot', mediaType: 'image', media }),
  ]
  b.edges = [{ id: 'pair', from: b.cards[0].id, to: b.cards[1].id }]
  b.flow = {
    plan: localPlan('Make a table'),
    prompt: 'Make a table',
    step: 1,
    log: ['previous'],
    provider: 'Local rules',
    inputIds: [b.cards[0].id],
    ids: [b.cards[0].id],
  }
  const change = await plan(
    emptyLibrary(),
    {
      type: 'importProject',
      pages: [
        { board: a, view: 'map' },
        { board: b, view: 'mood' },
      ],
      active: 1,
      name: 'Feature',
    },
    async () => undefined,
  )
  const p = currentProject(change.library)
  const files = await exportProject(
    p,
    async (id) => change.writes.find((w) => w.id === id),
    async (cards) =>
      cards.map((c) => ({
        ...c,
        media: c.assetId ? 'data:image/png;base64,' + btoa(c.assetId) : c.media,
        assetId: undefined,
      })),
  )
  return { a, b, files, p }
}
test('Whole-project files preserve card types, lock and style fields, page order and view. They deduplicate embedded assets.', async () => {
  const { a, b, files } = await fixture()
  assert.equal(files.files.filter((m) => m === media).length, 1)
  const [first, second] = files.pages[1].cards
  assert.ok('file' in first && 'file' in second)
  assert.equal(first.file, second.file)
  assert.ok(!JSON.stringify(files).includes('"assetId":'))
  const r = parseProject(JSON.parse(JSON.stringify(files)))!
  assert.equal(r.active, 1)
  assert.deepEqual(
    r.pages.map((n) => n.view),
    ['map', 'mood'],
  )
  assert.notEqual(r.pages[0].board.id, a.id)
  assert.equal(r.pages[0].board.cards.length, 20)
  assert.deepEqual(
    r.pages[1].board.edges,
    b.edges.map((e) => ({ ...e, c1: undefined, c2: undefined, label: '' })),
  )
  assert.equal(r.pages[1].board.cards[0].color, '#aa2233')
  assert.equal(r.pages[1].board.cards[0].meta?.textColor, '#663311')
  assert.equal(r.pages[1].board.flow?.step, 0)
  assert.deepEqual(r.pages[1].board.flow?.log, [])
  const restored = await restoreFiles(r, identity)
  assert.equal(restored[1].board.cards[1].media, media)
  assert.equal(restored[0].board.cards.length, a.cards.length)
  assert.equal(restored[1].board.cards.length, b.cards.length)
})
test('Malformed attachments, duplicate cards and missing pages are rejected before import. Single V2 files still parse.', async () => {
  const { files, p, b } = await fixture()
  assert.equal(parseProject(b), undefined)
  assert.equal(parse(b, 'b').cards.length, 2)
  assert.throws(() => parseProject({ ...files, active: 2 }))
  assert.throws(() => parseProject({ ...files, files: [] }))
  assert.throws(() => parseProject({ ...files, pages: [] }))
  files.pages[1].cards.push(files.pages[1].cards[0])
  assert.throws(() => parseProject(files))
  await assert.rejects(() => exportProject(p, async () => undefined, identity), /missing page/)
})
test('Project settings retain valid view order, colours, and hidden items. Search terms, unsafe keys and stale ids stay out.', async () => {
  const { files, b } = await fixture()
  const settings = files.pages[1].settings
  settings.mood.manual = ['missing', b.cards[1].id, b.cards[0].id]
  settings.mood.hidden = [b.cards[0].id]
  settings.mood.query = 'confidential editor search'
  settings.map.mode = '__proto__' as any
  const r = parseProject(files)!
  assert.deepEqual(r.pages[1].settings.mood.manual, [b.cards[1].id, b.cards[0].id])
  assert.deepEqual(r.pages[1].settings.mood.hidden, [b.cards[0].id])
  assert.equal(r.pages[1].settings.mood.query, '')
  assert.equal(r.pages[1].settings.map.mode, 'linked')
})
