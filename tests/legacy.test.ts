import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { importLegacy, isLegacy } from '../src/legacy'
import type { ImportResult } from '../src/model'

function fixture(filename: string) {
  return JSON.parse(readFileSync(new URL('../' + filename, import.meta.url), 'utf8'))
}
function get(board: ImportResult, id: string) {
  const card = board.cards.find((c) => c.id === id)
  assert.ok(card, 'Missing card ' + id)
  return card
}

for (const [filename, count] of [
  ['templates/Project/mood-board.json', 5],
  ['templates/Project/Demo.json', 25],
  ['templates/Project/video-outline.json', 39],
  ['templates/Project/Demo_DualSubMapper.json', 4],
  ['tutorial.json', 5],
] as const) {
  test('Migrates ' + filename + ' without changing IDs, layout, or input data', () => {
    const raw = fixture(filename),
      before = structuredClone(raw)
    assert.ok(isLegacy(raw))
    const result = importLegacy(raw, filename)
    assert.deepEqual(raw, before)
    assert.deepEqual(result, importLegacy(raw, filename))
    assert.equal(result.cards.length, count)
    assert.deepEqual(result.viewport, { ...raw.viewport.origin, zoom: raw.viewport.zoom })
    assert.deepEqual(result.warnings, [])
    assert.equal(result.edges.length, raw.wires.length)
    for (const r of [...raw.nodes, ...raw.textboxes, ...raw.groups, ...raw.checklists, ...raw.timelines]) {
      const c = get(result, String(r.id))
      assert.deepEqual(
        [c.x, c.y, c.w, c.h],
        [r.x ?? r.left, r.y ?? r.top, r.w ?? r.width, r.h ?? r.height].map(parseFloat),
      )
      assert.equal(c.locked, !!r.locked)
      if ('checked' in r) assert.equal(c.done, r.checked)
      if ('assetUrl' in r) assert.equal(c.url, r.meta.originalUrl ?? r.assetUrl)
      if ('content' in r) {
        assert.ok(c.body.trim())
        assert.doesNotMatch(c.body, /<[a-z/]|\u200b|&nbsp;/i)
      }
    }
  })
}

test('Reads saved boards, derives parent groups and keeps bilingual text and colour', () => {
  const data = fixture('templates/Project/Demo.json')
  const board = importLegacy({ name: 'Production plan', data }, 'saved.json')
  assert.equal(board.title, 'Production plan')
  const q = get(board, 't16')
  assert.equal(q.body, 'Q: 我的视频制作流程\n有哪些瓶颈？')
  assert.equal(q.parentId, 'g17')
  assert.equal(q.meta?.bgAlpha, 0.91)
  assert.equal(q.meta?.textColor, '#000000')
  assert.equal(get(board, 't25').meta?.fontSize, 100)
  assert.equal(get(board, 'n22').title, 'Transcriber Editor')
  assert.equal(get(board, 'n22').url, 'https://xsleuthx.github.io/Transcriber/')
  assert.equal(get(board, 'n71').meta?.embedUrl, data.nodes.find((n: any) => n.id === 'n71').assetUrl)
  const mood = importLegacy(fixture('templates/Project/mood-board.json'), 'mood.json')
  assert.equal(get(mood, 't7').body, 'Oppenheimer\nMood Board')
  assert.equal(get(mood, 't7').color, '#18202b')
  assert.equal(get(mood, 't7').meta?.textColor, '#e8edf7')
  assert.equal(get(mood, 'n14').parentId, 'g1')
})

test('Keeps all nine Video Outline marks, including a restored link and custom colour', () => {
  const data = fixture('templates/Project/video-outline.json')
  const tl = data.timelines[0]
  tl.markFill = 'rgb(18, 52, 86)'
  tl.timestamps[0].linkedGroupId = 'g16'
  const board = importLegacy(data, 'video-outline.json')
  const c = get(board, '17')
  assert.equal(c.kind, 'timeline')
  assert.equal(c.h, 6)
  assert.equal(c.parentId, 'g50')
  assert.equal(c.meta?.direction, 'h')
  assert.equal(c.meta?.markFill, '#123456')
  const marks = c.meta?.timestamps
  assert.ok(Array.isArray(marks))
  assert.equal(marks.length, 9)
  assert.equal(new Set(marks.map((m) => m.id)).size, marks.length)
  assert.deepEqual(
    marks.map(({ x, y, size, linkedGroupId }) => ({ x, y, size, linkedGroupId })),
    tl.timestamps,
  )
})

test('Converts rich text to inert plain text and keeps safe link destinations', () => {
  const data = {
    version: '4.8',
    textboxes: [
      {
        id: 't',
        style: { color: '#fff', background: 'rgba(255,255,255,0.9)' },
        content:
          '<div onclick="go()">A &amp; B &#x2014; 新</div><p>读&#x8005;<br>👩‍💻</p>' +
          '<script>skip</script><style>skip</style><iframe>skip</iframe><img src="ignore">' +
          '<a href="javascript:void(0)">plain</a> <a href="https://example.org/report">source</a>',
      },
      { id: 'p', content: 'Click to edit', hasPlaceholder: true },
    ],
  }
  const board = importLegacy(data, 'a.json')
  const t = get(board, 't')
  assert.equal(t.body, 'A & B — 新\n读者\n👩‍💻\nplain source')
  assert.equal(t.url, 'https://example.org/report')
  assert.deepEqual(t.meta?.links, [t.url])
  assert.equal(t.meta?.textColor, '#000000')
  assert.equal(t.meta?.originalTextColor, '#ffffff')
  assert.equal(get(board, 'p').body, '')
  assert.doesNotMatch(JSON.stringify(board), /onclick|javascript:|<script|skip|ignore/)
})

test('Restores locked cards, Bezier handles, explicit groups and mixed wire endpoints', () => {
  const c1 = { x: -42.5, y: 0 },
    c2 = { x: 0, y: 1.5 }
  const board = importLegacy(
    {
      version: '4.8',
      nodes: [{ id: 'n', kind: 'website', assetUrl: 'https://example.org', locked: true }],
      groups: [
        { id: 'outer', w: 500, h: 500 },
        { id: 'inner', w: 300, h: 300, locked: true },
      ],
      textboxes: [{ id: 't', content: 'Notes', parentId: 'outer' }],
      checklists: [{ id: 0, textHtml: '<b>Done</b>', checked: true, locked: true, fontSize: '14px' }],
      wires: [
        { id: 'w', fromId: 'n', toId: 't', c1, c2 },
        { source: 't', target: 0 },
        { fromId: 0, toId: 'absent' },
      ],
    },
    'board.json',
  )
  assert.equal(board.edges.length, 2)
  assert.deepEqual(board.edges[0], { id: 'w', from: 'n', to: 't', c1, c2 })
  assert.equal(board.edges[1].to, '0')
  assert.equal(board.warnings.length, 1)
  assert.match(board.warnings[0], /absent/)
  assert.equal(get(board, 'n').locked, true)
  assert.equal(get(board, 'inner').locked, true)
  assert.equal(get(board, 't').parentId, 'outer')
  const task = get(board, '0')
  assert.equal(task.parentId, 'inner')
  assert.equal(task.body, 'Done')
  assert.equal(task.done, true)
  assert.equal(task.locked, true)
  assert.equal(task.meta?.fontSize, 14)
})

test('Preserves embedded files and remote media, flags inaccessible files without losing cards', () => {
  const mime = ['image/png', 'video/mp4', 'application/pdf', 'audio/wav']
  const nodes = mime.map((m, i) => ({
    id: 'n' + i,
    assetUrl: 'data:' + m + ';base64,SGVsbG8=',
    meta: { file: { name: 'File ' + i } },
  }))
  const board = importLegacy(
    {
      version: '4.8',
      nodes: [
        ...nodes,
        { id: 'remote', kind: 'image', assetUrl: 'https://example.org/picture.jpg' },
        ...[
          'blob:stale',
          '[FILE_CONVERSION_ERROR]',
          'data:text/html;base64,QQ==',
          'data:image/png;base64,!!!',
          'javascript:alert(1)',
        ].map((assetUrl, i) => ({ id: 'bad' + i, kind: 'image', assetUrl })),
      ],
    },
    'media.json',
  )
  assert.equal(board.cards.length, 10)
  assert.equal(board.warnings.length, 5)
  nodes.forEach((n, i) => {
    const c = get(board, n.id)
    assert.equal(c.kind, ['image', 'video', 'pdf', 'audio'][i])
    assert.equal(c.mediaType, c.kind)
    assert.equal(c.title, n.meta.file.name)
    assert.equal(c.media, n.assetUrl)
    assert.equal(c.assetId, undefined)
    assert.equal(c.url, undefined)
  })
  assert.equal(get(board, 'remote').url, 'https://example.org/picture.jpg')
  assert.equal(get(board, 'remote').media, undefined)
  for (const c of board.cards.filter((c) => c.id.startsWith('bad'))) {
    assert.equal(c.url, undefined)
    assert.equal(c.media, undefined)
    assert.ok(c.body)
  }
})

test('Rejects unrelated JSON and repairs malformed records with deterministic IDs', () => {
  for (const raw of [
    null,
    {},
    [],
    { nodes: [], edges: [] },
    { cards: [], textboxes: [] },
    { version: '3', nodes: [] },
  ]) {
    assert.equal(isLegacy(raw), false)
    assert.throws(() => importLegacy(raw, 'input.json'))
  }
  const raw = {
    version: 4.8,
    textboxes: [null, { id: 't', left: 'bad', width: -1 }, { id: 't' }, { content: 'No ID' }],
  }
  const board = importLegacy(raw, 'example.json')
  assert.equal(board.cards.length, 3)
  assert.equal(new Set(board.cards.map((c) => c.id)).size, 3)
  assert.ok(board.cards.every((c) => Number.isFinite(c.x) && c.w > 0))
  assert.deepEqual(importLegacy(raw, 'example.json'), board)
  assert.equal(board.warnings.length, 2)
})

test('A 4 MiB local file stays intact and passes natural media dimensions on to other tools', () => {
  const assetUrl = 'data:image/png;base64,' + Buffer.alloc(4 * 1024 * 1024).toString('base64')
  const meta = {
    file: { name: 'frame.png', type: 'image/png', size: 4194304 },
    dimensions: { w: 3840, h: 2160 },
  }
  const board = importLegacy(
    { version: '4.8', nodes: [{ id: 'frame', kind: 'image', assetUrl, w: 800, h: 450, meta }] },
    'test.json',
  )
  const c = get(board, 'frame')
  assert.deepEqual(board.warnings, [])
  assert.equal(c.media, assetUrl)
  assert.equal(c.w, 800)
  assert.equal(c.meta?.width, 3840)
  assert.equal(c.meta?.height, 2160)
  assert.equal(c.meta?.fileSize, 4194304)
})

test('Generated IDs cannot capture later wires, including on vertical timelines', () => {
  const board = importLegacy(
    {
      version: '4.8',
      textboxes: [
        {},
        { id: 'legacy-textboxes-1', content: 'Target' },
        { id: 't' },
        { id: 't' },
        { id: 't-2', content: 'Source' },
      ],
      timelines: [
        {
          id: 7,
          direction: 'v',
          w: 8,
          h: 200,
          timestamps: [
            { id: 1, y: 50, size: 20 },
            { id: 1, y: 150 },
          ],
        },
      ],
      wires: [
        { fromId: 't-2', toId: 'legacy-textboxes-1' },
        { fromId: 't', toId: 7, id: 'legacy-wire-1' },
      ],
    },
    'ids.json',
  )
  assert.equal(get(board, board.edges[0].from).body, 'Source')
  assert.equal(get(board, board.edges[0].to).body, 'Target')
  assert.equal(board.edges[1].id, 'legacy-wire-1')
  assert.notEqual(board.edges[0].id, board.edges[1].id)
  const tl = get(board, board.edges[1].to)
  assert.equal(tl.meta?.direction, 'v')
  const marks = tl.meta?.timestamps
  assert.ok(Array.isArray(marks))
  assert.equal(marks[0].x, -6)
  assert.equal(marks[0].y, 50)
  assert.notEqual(marks[0].id, marks[1].id)
})
