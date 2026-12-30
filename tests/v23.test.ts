import assert from 'node:assert/strict'
import test from 'node:test'
import { card, fresh, remap, type Edge } from '../src/model'
import { parse } from '../src/schema'
import { moveShot, newShot, storyboardView, withShots } from '../src/storyboard'
import { exportFirstCut } from '../src/firstcut'
import { canvasPatch, groupLocks } from '../src/groups'
import { shifted, wirePath } from '../src/wires'
import { arrangeMap } from '../src/mapView'
import { researchBoard } from '../src/researchBoard'
import { researchAnswer, researchRequest, validResearch } from '../src/personal.mjs'
const a = card({ id: 'a', w: 200, h: 90 }),
  b = card({ id: 'b', x: 520, y: 20, w: 200, h: 90 })
const e: Edge = {
  id: 'line',
  from: a.id,
  to: b.id,
  route: { start: 'top', end: 'bottom', bend: { x: 55, y: 100 } },
  mapRoute: { bend: { x: -20, y: -72 } },
}
test('wire ports, independent Bézier drags, backup, movement and duplication', () => {
  const raw = wirePath(a, b, e, false, { start: 'top', end: 'bottom' })
  const bent = wirePath(a, b, e, false)
  assert.equal(bent.sx, 100)
  assert.equal(bent.sy, 0)
  assert.equal(bent.ey, 110)
  assert.equal(bent.mx, raw.mx + 55)
  assert.ok(Math.abs(bent.my - raw.my - 100) < 0.01)
  const map = wirePath(a, b, e, true)
  assert.equal(map.my, wirePath(a, b, e, true, {}).my - 72)
  const board = { ...fresh(), cards: [a, b], edges: [e] }
  const c = canvasPatch(board, new Map([a, b].map((n) => [n.id, shifted(n, 45, 31, false)])))
  assert.equal(wirePath(c.cards[0], c.cards[1], c.edges[0], false).mx, bent.mx + 45)
  const dup = remap(c.cards, c.edges)
  assert.deepEqual(dup.edges[0].mapRoute, e.mapRoute)
  assert.deepEqual(parse(board, 'page.json').edges[0].route, e.route)
})
test('map offsets and map wire changes do not affect the canvas', () => {
  const layout = (cards: (typeof a)[]) => arrangeMap(cards, [e], { mode: 'all', context: true })
  const initial = layout([a, b]),
    after = layout([a, b].map((n) => ({ ...n, ...shifted(n, 160, -50, true) })))
  for (const [i, n] of after.cards.entries()) {
    assert.equal(n.x, initial.cards[i].x + 160)
    assert.equal(n.y, initial.cards[i].y - 50)
  }
  assert.equal(a.x, 0)
  assert.equal(b.y, 20)
  assert.deepEqual(after.edges[0].mapRoute, e.mapRoute)
})
test('storyboard folds only owned shots, preserves old external wires, shot order, duration, and lock', () => {
  const scene = card({ kind: 'scene', title: 'Story' })
  const one = { ...newShot(scene), body: 'First' },
    two = { ...newShot(scene), body: 'Second', meta: { duration: 8 } }
  const board = {
    ...fresh(),
    cards: [scene, one, a, two],
    edges: [
      { ...e, from: scene.id, to: one.id },
      { ...e, id: 'external', from: one.id, to: a.id },
    ],
  }
  const view = storyboardView(board.cards, board.edges)
  assert.deepEqual(view.cards, [scene, a])
  assert.equal(view.edges.length, 1)
  assert.equal(view.edges[0].from, scene.id)
  assert.equal(board.edges[1].from, one.id)
  assert.deepEqual(storyboardView([one], []).cards, [one])
  const moved = moveShot(board, two.id, one.id)
  assert.equal(moved.cards[2], a)
  const ids = withShots(moved.cards, [scene.id])
  const exported = exportFirstCut(
    moved.cards.filter((n) => ids.has(n.id)),
    'Test',
  )
  assert.deepEqual(
    exported.shots.map((n) => n.prompt),
    ['Second', 'First'],
  )
  assert.equal(exported.shots[0].video.duration, 8)
  const locked = { ...board, cards: [{ ...scene, locked: true }, one, two] }
  assert.equal(moveShot(locked, one.id, two.id), locked)
  assert.equal(groupLocks(locked.cards).get(one.id)?.id, scene.id)
})
const opts = {
  web: true,
  visuals: [{ label: 'Still', data: 'data:image/jpeg;base64,/9j/AAAA' }],
  board: true,
}
test('web and images use only Responses with a fixed tool, data URLs and no persistent state', () => {
  const { payload } = researchRequest(
    { id: 'openai', model: 'model', key: 'fictional-test-token' },
    { history: [], prompt: 'Research', context: 'x', research: opts },
  )
  assert.deepEqual(payload.tools, [{ type: 'web_search', external_web_access: true }])
  assert.equal(payload.store, false)
  assert.ok(!JSON.stringify(payload).includes('fictional-test-token'))
  assert.equal(validResearch({ ...opts, visuals: Array(4).fill(opts.visuals[0]) }), false)
  assert.equal(
    validResearch({ ...opts, visuals: [{ label: 'x', data: 'https://example.com/a.jpg' }] }),
    false,
  )
  assert.equal(validResearch({ ...opts, url: 'https://example.com' }), false)
})
test('require provider citations and create a connected board from grounded headings', () => {
  const answer = '# Topic\n## Evidence\nFigure 1.\n## Open questions\nWho said it?'
  const data = (url: string) => ({
    status: 'completed',
    output: [
      { type: 'web_search_call', status: 'completed' },
      {
        type: 'message',
        role: 'assistant',
        content: [
          {
            type: 'output_text',
            text: answer,
            annotations: [
              { type: 'url_citation', end_index: answer.indexOf('1.') + 2, title: 'Example', url },
            ],
          },
        ],
      },
    ],
  })
  assert.throws(() => researchAnswer(data('javascript:alert(1)'), true))
  assert.throws(() => researchAnswer({ ...data('https://example.com'), status: 'incomplete' }, true))
  const result = researchAnswer(data('https://example.com'), true)
  const out = researchBoard({ ...result, model: 'Test', page: 'Research', sources: [], question: 'Check' })
  assert.equal(out.title, 'Topic')
  assert.equal(out.cards.filter((c) => c.kind === 'question').length, 1)
  assert.equal(out.cards.find((c) => c.kind === 'source')?.url, 'https://example.com/')
  assert.ok(out.cards.some((c) => c.body.includes('[W1](https://example.com/)')))
  assert.equal(out.edges.length, out.cards.length - 1)
  assert.doesNotThrow(() => parse(out, 'research.json'))
})
