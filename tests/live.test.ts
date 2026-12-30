import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WS from 'ws'
import { SharedPage } from '../src/sharedPage'
import { invite, Room, makeKey, seal, unseal, newSecret } from '../src/room'
import { fresh, card, type Board } from '../src/model'
// @ts-expect-error Node relay is a standalone JS entry point.
import { roomServer } from '../rooms.mjs'

function sample() {
  const b = fresh('Interviews')
  b.cards = [
    card({ id: 'a', body: 'Before', meta: { credit: 'Team', city: 'Tokyo' } }),
    card({ id: 'b', kind: 'question', title: 'Why?' }),
  ]
  b.edges = [{ id: 'ab', from: 'a', to: 'b' }]
  return b
}
test('Independent field, text, wire and metadata edits converge. Undo preserves the other person’s work', () => {
  const a = new SharedPage(),
    b = new SharedPage(),
    seed = sample()
  a.seed(seed)
  b.receive(a.snapshot())
  const alice = a.read(),
    bob = b.read()
  const first = structuredClone(alice),
    second = structuredClone(bob)
  first.cards[0].body = '🎥 Before'
  first.cards[0].meta!.credit = 'Ann'
  first.edges[0].route = { bend: { x: 2, y: 44 } }
  second.cards[0].body = 'Before 完'
  second.cards[0].meta!.city = 'Singapore'
  second.cards[0].x = 290
  second.cards.push(card({ id: 'another' }))
  a.edit(alice, first)
  b.edit(bob, second)
  a.receive(b.snapshot())
  b.receive(a.snapshot())
  assert.deepEqual(a.read().cards, b.read().cards)
  assert.equal(b.read().cards[0].body, '🎥 Before 完')
  assert.deepEqual(b.read().cards[0].meta, { credit: 'Ann', city: 'Singapore' })
  assert.equal(b.read().edges[0].route?.bend?.y, 44)
  a.undo.undo()
  b.receive(a.snapshot())
  assert.equal(b.read().cards[0].body, 'Before 完')
  assert.equal(b.read().cards[0].x, 290)
  assert.equal(a.read().cards.length, 3)
  a.dispose()
  b.dispose()
})
test('Only the page travels. Files stay local and concurrently deleted endpoints do not create dangling links', async () => {
  const a = new SharedPage(),
    b = new SharedPage(),
    seed = sample()
  seed.cards[0].assetId = 'private-test-file'
  seed.cards[0].media = 'data:image/png;base64,abc'
  seed.cards[0].meta = { apiKey: 'test-only-secret' }
  seed.flow = { prompt: 'do-not-share' } as Board['flow']
  a.seed(seed)
  const raw = a.snapshot()
  assert.doesNotMatch(
    new TextDecoder().decode(raw),
    /private-test-file|data:image|test-only-secret|do-not-share/,
  )
  assert.equal(a.read().cards[0].assetId, seed.cards[0].assetId)
  b.receive(raw)
  assert.equal(b.read().cards[0].assetId, undefined)
  const removed = { ...seed, cards: seed.cards.slice(1), edges: [] }
  a.edit(seed, removed)
  b.edit(seed, { ...seed, edges: [...seed.edges, { id: 'ba', from: 'b', to: 'a' }] })
  a.receive(b.snapshot())
  assert.deepEqual(a.read().edges, [])
  const secret = newSecret(),
    key = await makeKey(secret)
  assert.equal(invite('#live=' + 'a'.repeat(32) + '.' + secret)?.secret, secret)
  const packet = await seal(key, raw)
  assert.deepEqual(await unseal(key, packet.buffer), raw)
  await assert.rejects(unseal(await makeKey(newSecret()), packet.buffer))
  a.dispose()
  b.dispose()
})

const origin = 'https://blankspace-studio.onrender.com'
async function wait(check: () => boolean, ms = 6500) {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) throw Error('Room state timed out')
    await new Promise((r) => setTimeout(r, 15))
  }
}
test('Live relay connects two clients, replays missed changes, restricts origins and invalidates ended invites', async (t) => {
  const server = roomServer({ origin, grace: 100 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const endpoint = 'ws://127.0.0.1:' + server.address().port + '/live'
  const bad = new WS(endpoint, { origin: 'https://example.invalid' })
  await once(bad, 'error')
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'WebSocket'),
    loc = Object.getOwnPropertyDescriptor(globalThis, 'location')
  Object.defineProperty(globalThis, 'location', { value: new URL(origin), configurable: true })
  Object.defineProperty(globalThis, 'WebSocket', {
    value: class extends WS {
      constructor(url: string) {
        super(url, { origin })
      }
    },
    configurable: true,
  })
  const seed = sample()
  let draft = fresh(),
    local = seed
  const a = new Room(
    'Producer',
    () => {},
    () => {
      local = a.page.read(local)
    },
    endpoint,
  )
  const b = new Room(
    'Editor',
    () => {},
    () => {
      draft = b.page.read(draft)
    },
    endpoint,
  )
  const c = new Room(
    'Guest',
    () => {},
    () => {},
    endpoint,
  )
  t.after(() => {
    a.dispose()
    b.dispose()
    c.dispose()
    server.close()
    for (const [name, desc] of [
      ['WebSocket', saved],
      ['location', loc],
    ] as const)
      if (desc) Object.defineProperty(globalThis, name, desc)
      else Reflect.deleteProperty(globalThis, name)
  })
  await a.start(null, seed)
  await wait(() => !!a.info.url)
  const link = invite(new URL(a.info.url).hash)!
  await b.start(link)
  await wait(() => b.info.state === 'Live' && a.info.peers.length === 2)
  assert.equal(draft.cards[0].body, 'Before')
  assert.equal(b.info.owner, false)
  b.socket?.send('{"t":"end"}')
  b.point('canvas', 'a', { x: 71, y: -31 })
  await wait(() => a.info.peers.some((p) => p.x === 71 && p.card === 'a'))
  function edit(room: Room, board: Board, i: number, value: string) {
    const next = structuredClone(board)
    next.cards[i].title = value
    room.page.edit(board, next)
    return next
  }
  draft = edit(b, draft, 0, 'First edit')
  await wait(() => local.cards[0].title === 'First edit' && !b.info.pending)
  b.socket!.close()
  await wait(() => b.info.state === 'Reconnecting')
  draft = edit(b, draft, 0, 'Offline edit')
  local = edit(a, local, 1, 'Online edit')
  await wait(() => b.info.state === 'Live' && !b.info.pending && local.cards[0].title === 'Offline edit')
  assert.equal(draft.cards[1].title, 'Online edit')
  a.dispose(true)
  await wait(() => b.info.state === 'Ended')
  await c.start(link)
  await wait(() => c.info.state === 'Ended')
  assert.match(c.info.error || '', /expired/)
})

test('Two event drags on a single timeline merge without overwriting one another', () => {
  const a = new SharedPage(),
    b = new SharedPage()
  const seed = sample()
  seed.cards[0].kind = 'timeline'
  seed.cards[0].meta = {
    events: [
      { id: 'p', title: 'Event A', offset: 0 },
      { id: 'q', title: 'Event B', offset: 0.3 },
    ],
  }
  a.seed(seed)
  b.receive(a.snapshot())
  function drag(page: SharedPage, index: number, offset: number) {
    const start = page.read(),
      next = structuredClone(start)
    const list = next.cards[0].meta!.events as { offset: number }[]
    list[index].offset = offset
    page.edit(start, next)
  }
  drag(a, 0, 0.17)
  drag(b, 1, 0.82)
  a.receive(b.snapshot())
  b.receive(a.snapshot())
  assert.deepEqual(a.read().cards[0].meta, b.read().cards[0].meta)
  assert.deepEqual(
    (a.read().cards[0].meta!.events as { offset: number }[]).map((e) => e.offset),
    [0.17, 0.82],
  )
  a.dispose()
  b.dispose()
})
