import test from 'node:test'
import assert from 'node:assert/strict'
import { card, fresh, type Board, type View } from '../src/model.ts'
import {
  currentPage,
  currentProject,
  emptyLibrary,
  plan,
  reconcile,
  remember,
  type WorkspaceAction,
} from '../src/workspace.ts'

// In-memory page records let us test the planner's writes, deletions and copy mappings without IndexedDB.
async function workspace() {
  const records = new Map<string, Board>()
  let library = emptyLibrary()
  async function apply(action: WorkspaceAction) {
    const before = structuredClone(library)
    const changes = await plan(library, action, async (id) => records.get(id))
    assert.deepEqual(library, before)
    assert.equal(changes.library.revision, before.revision + 1)
    for (const b of changes.writes) records.set(b.id, b)
    for (const id of changes.removed) records.delete(id)
    library = changes.library
    return changes
  }
  await apply({ type: 'newProject', name: 'Night shift', folderId: '' })
  return {
    records,
    apply,
    get library() {
      return library
    },
    get project() {
      return currentProject(library)
    },
    get page() {
      return currentPage(currentProject(library))
    },
    async pageFor(name: string, view: View, seed?: Board) {
      await apply({ type: 'newPage', name, view, seed })
      return currentPage(currentProject(library)).id
    },
    async folder(name: string, folderId = '') {
      await apply({ type: 'newFolder', name, folderId })
      return library.folders.find((f) => f.name === name)!.id
    },
  }
}

test('V2.1.2 boards migrate once, retaining original storage keys and the last open board', () => {
  const old = [
    { id: 'old-1', title: 'Archive', updated: 100, count: 3 },
    { id: 'old-2', title: '访谈', updated: 250, count: 2 },
  ]
  const first = reconcile(undefined, old, 'old-2')
  assert.deepEqual(
    first.projects.map((p) => [p.name, p.folderId, p.pages.length, p.activePage]),
    [
      ['Archive', '', 1, 'old-1'],
      ['访谈', '', 1, 'old-2'],
    ],
  )
  assert.deepEqual(currentPage(currentProject(first)), { id: 'old-2', name: 'Page 1', view: 'canvas' })
  const again = reconcile(first, old, 'old-2')
  assert.deepEqual(again, first)
  const next = reconcile(first, [...old, { id: 'late', title: '', updated: 400, count: 0 }])
  assert.equal(next.projects.length, 3)
  assert.equal(next.activeProject, first.activeProject)
  assert.equal(next.projects.find((p) => p.activePage === 'late')!.name, 'Untitled project')
  assert.equal(first.projects.length, 2)
})

test('Nested folders reject cycles, missing destinations and deletion while occupied', async () => {
  const w = await workspace()
  const root = await w.folder('Newsroom'),
    child = await w.folder('Documentaries', root),
    leaf = await w.folder('Interviews', child)
  const id = w.project.id
  await w.apply({ type: 'move', id, folderId: leaf })
  const before = structuredClone(w.library)
  for (const folderId of [root, child, leaf]) {
    await assert.rejects(w.apply({ type: 'move', id: root, folderId }), /contain itself/)
    await assert.rejects(w.apply({ type: 'delete', id: folderId }), /contents/)
  }
  await assert.rejects(w.apply({ type: 'move', id, folderId: 'gone' }), /Folder/)
  await assert.rejects(w.apply({ type: 'delete', id }), /another project/)
  assert.deepEqual(w.library, before)
  await w.apply({ type: 'rename', id: child, name: '  Long form  ' })
  await w.apply({ type: 'move', id: child, folderId: '' })
  await w.apply({ type: 'delete', id: root })
  assert.deepEqual(
    w.library.folders.map((f) => [f.name, f.folderId]),
    [
      ['Long form', ''],
      ['Interviews', child],
    ],
  )
  assert.equal(w.project.folderId, leaf)
})

test('Pages remember their own view after switching, reordering and reopening', async () => {
  const w = await workspace()
  const canvas = w.page.id
  const table = await w.pageFor('Rights', 'table')
  const map = await w.pageFor('Evidence', 'map')
  const mood = await w.pageFor('Colour', 'mood')
  const secondMap = await w.pageFor('Scenes', 'map')
  await w.apply({ type: 'orderPage', id: map, by: -1 })
  await w.apply({ type: 'orderPage', id: mood, by: 1 })
  assert.equal(w.page.id, secondMap)
  assert.deepEqual(
    w.project.pages.map((p) => p.id),
    [canvas, map, table, secondMap, mood],
  )
  await assert.rejects(w.apply({ type: 'orderPage', id: canvas, by: -1 }), /boundary/)
  await assert.rejects(w.apply({ type: 'orderPage', id: mood, by: 1 }), /boundary/)
  await w.apply({ type: 'selectPage', id: map })
  remember(w.library, w.records.get(map)!, 'table')
  assert.throws(() => remember(w.library, w.records.get(secondMap)!, 'flow'), /Page changed/)
  assert.deepEqual(
    w.project.pages.map((p) => p.view),
    ['canvas', 'table', 'table', 'map', 'mood'],
  )
  await w.apply({ type: 'renamePage', id: map, name: '  Evidence log  ' })
  assert.equal(w.records.get(map)!.title, 'Evidence log')
  const restored = reconcile(w.library, [
    { id: map, title: 'Stale title', updated: w.project.updated + 40, count: 0, view: 'flow' },
  ])
  assert.deepEqual(currentPage(currentProject(restored)), { id: map, name: 'Evidence log', view: 'flow' })
  assert.equal(currentProject(restored).updated, w.project.updated + 40)
  assert.equal(w.page.view, 'table')
})

function research(analyze = true): Board {
  const b = fresh('Sources')
  b.cards = [
    card({ id: 'pdf', kind: 'pdf', assetId: 'attachment-42', mediaType: 'pdf' }),
    card({ id: 'quote', kind: 'quote', meta: { sourceId: 'pdf', page: 2 }, tags: ['source'] }),
  ]
  b.edges = [{ id: 'link', from: 'pdf', to: 'quote', label: 'Evidence' }]
  b.flow = {
    analyze,
    inputIds: ['pdf'],
    ids: ['quote'],
    step: 4,
    log: ['Approved'],
    provider: 'Local rules',
    prompt: 'Review clips',
    plan: {
      title: 'Edit',
      view: 'table',
      filters: ['quote'],
      outputs: ['firstcut'],
      notes: [{ title: 'Original', body: 'Text', sourceIds: ['quote'] }],
    },
  }
  return b
}

test('Page duplication preserves page-local attachment references and gives each page editable metadata', async () => {
  const w = await workspace()
  const source = await w.pageFor('Interview', 'map', research())
  const original = w.records.get(source)!
  const changes = await w.apply({ type: 'duplicatePage', id: source, name: 'Alternate' })
  const copy = w.records.get(w.page.id)!
  assert.notEqual(copy.id, source)
  assert.equal(copy.title, 'Alternate')
  assert.equal(w.page.view, 'map')
  assert.deepEqual([...changes.copies], [[copy.id, source]])
  assert.deepEqual(copy.cards, original.cards)
  assert.deepEqual(copy.edges, original.edges)
  copy.cards[1].meta!.page = 5
  copy.edges[0].label = 'Context'
  copy.cards[1].tags!.push('fact check')
  assert.equal(original.cards[1].meta!.page, 2)
  assert.equal(original.edges[0].label, 'Evidence')
  assert.deepEqual(original.cards[1].tags, ['source'])
})

test('Moving an active page preserves its identity and leaves both projects with valid start pages', async () => {
  const w = await workspace()
  const destination = w.project.id,
    targetPage = w.page.id
  await w.apply({ type: 'newProject', name: 'Second cut', folderId: '' })
  const source = w.project.id,
    initial = w.page.id
  await assert.rejects(w.apply({ type: 'movePage', id: initial, projectId: destination }), /at least one/)
  const id = await w.pageFor('Shots', 'mood', research())
  await assert.rejects(w.apply({ type: 'movePage', id, projectId: source }), /another project/)
  const change = await w.apply({ type: 'movePage', id, projectId: destination })
  assert.deepEqual(change.removed, [])
  assert.equal(change.writes.length, 0)
  assert.equal(w.page.id, initial)
  await w.apply({ type: 'open', id: destination })
  assert.equal(w.page.id, targetPage)
  assert.deepEqual(w.project.pages.at(-1), { id, name: 'Shots', view: 'mood' })
  await w.apply({ type: 'delete', id: source })
  assert.deepEqual([...w.records.keys()].sort(), [targetPage, id].sort())
})

test('Deleting a page selects the next neighbour, falls back to the previous, and protects the last page', async () => {
  const w = await workspace()
  const first = w.page.id,
    middle = await w.pageFor('Interview', 'table'),
    last = await w.pageFor('Coverage', 'mood')
  await w.apply({ type: 'selectPage', id: middle })
  assert.deepEqual((await w.apply({ type: 'deletePage', id: middle })).removed, [])
  assert.equal(w.page.id, last)
  await w.apply({ type: 'deletePage', id: last })
  assert.equal(w.page.id, first)
  await assert.rejects(w.apply({ type: 'deletePage', id: first }), /at least one/)
  assert.deepEqual([...w.records.keys()], [first,middle,last])
  assert.deepEqual(w.project.trash?.map(t=>t.id).sort(),[middle,last].sort())
  await w.apply({type:'batch',op:'restore',ids:[middle]})
  assert.ok(w.project.pages.some(t=>t.id===middle))
  await w.apply({type:'batch',op:'purge',ids:[last]})
  assert.equal(w.records.has(last),false)
})

test('Custom templates are snapshots of all pages, clear workflow approvals and create independent projects', async () => {
  const w = await workspace()
  const source = w.project.id,
    templates = await w.folder('Templates')
  const analyzed = await w.pageFor('Interviews', 'table', research())
  const manual = await w.pageFor('Plan', 'flow', research(false))
  await w.apply({ type: 'selectPage', id: analyzed })
  const original = w.records.get(analyzed)!
  const snapshot = await w.apply({
    type: 'saveTemplate',
    id: source,
    name: 'Video investigation',
    folderId: templates,
  })
  const template = w.library.projects.find((p) => p.template)!
  assert.equal(w.project.id, source)
  assert.equal(template.folderId, templates)
  assert.equal(template.pages.length, 3)
  assert.deepEqual(
    template.pages.map((p) => snapshot.copies.get(p.id)),
    w.project.pages.map((p) => p.id),
  )
  assert.equal(template.activePage, template.pages[1].id)
  const saved = w.records.get(template.activePage)!
  assert.deepEqual(saved.flow, {
    ...original.flow,
    step: 0,
    log: [],
    ids: [],
    plan: { ...original.flow!.plan, notes: [] },
  })
  assert.deepEqual(
    w.records.get(template.pages[2].id)!.flow!.plan.notes,
    w.records.get(manual)!.flow!.plan.notes,
  )
  assert.equal(original.flow!.step, 4)
  original.cards[1].meta!.page = 9
  assert.equal(saved.cards[1].meta!.page, 2)
  await assert.rejects(w.apply({ type: 'open', id: template.id }), /template/)
  await assert.rejects(w.apply({ type: 'movePage', id: manual, projectId: template.id }), /another project/)
  await assert.rejects(w.apply({ type: 'delete', id: templates }), /contents/)
  const used = await w.apply({
    type: 'useTemplate',
    id: template.id,
    name: 'Next investigation',
    folderId: '',
  })
  assert.equal(w.project.template, false)
  assert.equal(w.project.name, 'Next investigation')
  assert.equal(w.page.view, 'table')
  assert.deepEqual(
    w.project.pages.map((p) => used.copies.get(p.id)),
    template.pages.map((p) => p.id),
  )
  assert.equal(new Set(w.library.projects.flatMap((p) => p.pages.map((t) => t.id))).size, 9)
  const created = w.records.get(w.page.id)!
  assert.deepEqual(created.flow, saved.flow)
  created.cards[1].meta!.page = 7
  assert.equal(saved.cards[1].meta!.page, 2)
  assert.equal(original.cards[1].meta!.page, 9)
})

test('An incomplete multi-page copy fails without changing the original library or its records', async () => {
  const w = await workspace()
  const first = w.page.id
  await w.pageFor('Media', 'mood', research())
  w.records.delete(first)
  const before = structuredClone(w.library),
    records = structuredClone(w.records)
  await assert.rejects(
    w.apply({ type: 'duplicate', id: w.project.id, name: 'Incomplete', folderId: '' }),
    /missing/,
  )
  assert.deepEqual(w.library, before)
  assert.deepEqual(w.records, records)
})
test('Repeated imports have distinct names and never replace the original page', async () => {
  let library = emptyLibrary()
  for (let i = 0; i < 3; i++) {
    const next = await plan(
      library,
      {
        type: 'importProject',
        name: 'Series',
        active: 0,
        pages: [{ board: fresh('Page 1'), view: 'table' }],
      },
      async () => undefined,
    )
    assert.equal(next.removed.length, 0)
    library = next.library
  }
  assert.deepEqual(
    library.projects.map((p) => p.name),
    ['Series (3)', 'Series (2)', 'Series'],
  )
  assert.equal(new Set(library.projects.map((p) => p.activePage)).size, 3)
})
