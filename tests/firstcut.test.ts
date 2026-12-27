import test from 'node:test'
import assert from 'node:assert/strict'
import { card } from '../src/model'
import { exportFirstCut, importFirstCut, isFirstCut } from '../src/firstcut'

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

test('V3 maps shotIds in scene order, keeps frame data and does not import provider settings', () => {
  const raw = {
    version: 3,
    settings: { baseUrl: 'http://localhost:8188', apiKey: 'omit-me' },
    scenes: [
      { id: 'opening', name: '序幕', desc: 'Dawn', shotIds: ['b', 'a'] },
      { id: 'end', name: 'End', shotIds: ['c'] },
    ],
    shots: [
      { id: 'a', title: 'Wide', prompt: 'A street', media: { display: 'output', outputAssetId: 'web' } },
      {
        id: 'b',
        title: 'Detail',
        w: 768,
        h: 1024,
        status: 'done',
        prompt: 'Rainfall',
        media: { display: 'input', inputAssetId: 'local', outputAssetId: 'web' },
        video: { duration: 8 },
      },
      { id: 'c', title: 'Sky', video: { currentAssetId: 'movie' } },
    ],
    assets: [
      { id: 'local', embeddedDataURL: pixel, blobKey: 'omit-me' },
      { id: 'web', sourceUrl: 'https://example.org/frame.jpg' },
      { id: 'movie', sourceUrl: 'https://example.org/movie.mp4', mediaKind: 'video' },
    ],
  }
  const { title, cards, edges, warnings } = importFirstCut(raw, 'Sequence.json')
  assert.equal(title, 'Sequence')
  assert.deepEqual(warnings, [])
  assert.deepEqual(
    cards.map((c) => c.title),
    ['序幕', 'Detail', 'Wide', 'End', 'Sky'],
  )
  assert.equal(cards[0].body, 'Dawn')
  assert.equal(cards[1].body, 'Rainfall')
  assert.equal(cards[1].media, pixel)
  assert.equal(cards[1].meta?.shotId, 'b')
  assert.equal(cards[1].meta?.mediaAssetId, 'local')
  assert.equal(cards[2].meta?.shotIndex, 2)
  assert.equal(cards[2].url, 'https://example.org/frame.jpg')
  assert.equal(cards[4].mediaType, 'video')
  assert.equal(cards[4].url, 'https://example.org/movie.mp4')
  assert.deepEqual(
    edges.map((e) => [e.from, e.to]),
    cards.filter((c) => c.kind === 'shot').map((c) => [c.parentId, c.id]),
  )
  assert.equal(cards[4].parentId, cards[3].id)
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length)
  assert.doesNotMatch(JSON.stringify(cards), /omit-me|localhost/)
  const selected = exportFirstCut([cards[1], cards[4]], 'Selection')
  assert.deepEqual(
    selected.scenes.map((s) => s.name),
    ['序幕', 'End'],
  )
  assert.equal(selected.shots[0].w, 768)
  assert.equal(selected.shots[0].video.duration, 8)
  assert.equal(selected.shots[1].media.inputAssetId, null)
})

test('legacy V2 inline images and flat shot lists survive with usable ordering', () => {
  const raw = {
    version: 2,
    shots: [
      { title: 'A', prompt: 'First', initDataURL: pixel },
      { title: 'B', prompt: 'Second', localThumbDataURL: pixel },
    ],
  }
  assert.ok(isFirstCut(raw))
  const board = importFirstCut(raw, 'old.json')
  assert.deepEqual(
    board.cards.map((c) => c.media),
    [undefined, pixel, pixel],
  )
  assert.equal(board.edges.length, 2)
  assert.equal(isFirstCut({ meta: { app: 'shotlist-maker' }, shots: [{ prompt: 'A' }] }), false)
  assert.equal(isFirstCut({ shots: [{ filename: 'frame.png' }] }), false)
  assert.throws(() => importFirstCut(null, 'wrong.json'), /First Cut/)
})

test('invalid scene references and orphaned shots cause warnings without duplicating or losing shots', () => {
  const board = importFirstCut(
    {
      shots: [{ id: 1 }, { id: 2 }, { id: 2 }, { title: 'Untitled' }],
      scenes: [{ name: 'Scene', shotIds: [1, 1, 'gone', 2] }],
    },
    'draft.json',
  )
  assert.deepEqual(
    board.cards.map((c) => c.kind),
    ['scene', 'shot', 'shot', 'scene', 'shot', 'shot'],
  )
  assert.equal(board.cards.at(-1)?.title, 'Untitled')
  assert.equal(board.warnings.length, 2)
})

test('skip local, credentialed and unsupported media, and prefer a portable fallback', () => {
  const urls = [
    'blob:example',
    'file:///dir/frame.png',
    'http://localhost:8188/view',
    'https://example.org/a?token=omit-me',
    'https://username:omit-me@example.org/frame.png',
    'https://127.0.0.1/a',
  ]
  const board = importFirstCut(
    {
      shots: urls.map((_url, i) => ({
        id: i,
        media: { outputAssetId: i, inputAssetId: i ? null : 'ref' },
      })),
      assets: [
        ...urls.map((sourceUrl, i) => ({
          id: i,
          sourceUrl,
          embeddedDataURL: 'data:text/html;base64,WA==',
        })),
        { id: 'ref', embeddedDataURL: pixel },
      ],
    },
    'media.json',
  )
  assert.equal(board.cards[1].media, pixel)
  assert.ok(board.cards.slice(2).every((c) => !c.media && !c.url))
  assert.equal(board.warnings.length, 2)
  assert.doesNotMatch(JSON.stringify(board), /omit-me|localhost|file:|blob:|data:text/)
})

test('new V3 project preserves headings, explicit order and portable input assets, with no generation state', () => {
  const scene = card({ kind: 'scene', title: 'Opening', body: 'Storm clouds' })
  const shot = card({
    kind: 'shot',
    title: 'Shot 17',
    body: 'Blue sky',
    parentId: scene.id,
    media: pixel,
    meta: { status: 'running', taskId: 'omit-me', baseUrl: 'omit-me', assetId: 'omit-me' },
  })
  const next = card({ kind: 'scene', title: 'After' })
  const image = card({ kind: 'image', title: 'Sunlight', url: 'https://example.org/sun.png' })
  const out = exportFirstCut([scene, shot, next, image], 'Draft')
  assert.equal(out.version, 3)
  assert.equal(out.currentSceneId, out.scenes[0].id)
  assert.equal(out.scenes[0].desc, 'Storm clouds')
  assert.deepEqual(
    out.scenes.map((s) => s.shotIds),
    out.shots.map((s) => [s.id]),
  )
  assert.equal(out.shots[0].status, 'idle')
  assert.equal(out.shots[0]._titleAuto, false)
  assert.equal(out.shots[0].media.inputAssetId, out.assets[0].id)
  assert.equal(out.assets[0].embeddedDataURL, pixel)
  assert.equal(out.assets[1].sourceUrl, image.url)
  assert.doesNotMatch(JSON.stringify(out), /settings|omit-me|running/)
  const board = importFirstCut(JSON.parse(JSON.stringify(out)), 'saved.json')
  assert.deepEqual(
    board.cards.map((c) => c.title),
    ['Opening', 'Shot 17', 'After', 'Sunlight'],
  )
  assert.equal(board.cards[1].media, pixel)
  assert.equal(board.cards[3].url, image.url)
  const flat = exportFirstCut([image, shot], 'Order')
  assert.deepEqual(
    flat.shots.map((s) => s.title),
    ['Sunlight', 'Shot 17'],
  )
})
