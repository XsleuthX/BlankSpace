import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestMedia, scout, commonsResults, probe, related, type MediaLead } from '../src/mediaScout'
import { composeBoard, prepareComposition, compositionInput } from '../src/composition'
import { researchPlan } from '../src/researchBoard'
import { chatRequest } from '../src/personal.mjs'
import { recordKey, resource } from '../src/researchSources'

const topic = 'Blue Lagoon'
const base = {
  question:
    'Private text. Plan a travel film with meals and a buffer for 48 hours. Budget USD 350 with reserve.',
  model: 'Example',
  page: 'Private project',
  sources: [],
  answer: 'Profile [W1]',
  links: [{ title: 'Profile', url: 'https://example.org/source' }],
}
const draft = {
  title: 'Look closer',
  hook: 'Where?',
  turn: 'A reflection',
  payoff: 'See it twice',
  lead: 'Reported profile [W1]',
  scene: ['Water', 'A walker', 'Reflected', 'Return'],
  seconds: [5, 6, 8, 5],
  group: ['Opening', 'Discovery', 'Closing'],
  act: [1, 2, 2, 3],
  story: [
    'Walk down to the lake',
    'What did the walker see? [W1]',
    'See how this reflection changes the shot',
    'Let us come back here',
  ],
  shot: [['Wide'], ['Walk'], ['Tilt'], ['Wide']],
  image: 'wide',
  video: 'demo',
  pdf: 'report',
  timeline: [
    ['D1 06:00', 'Dawn'],
    ['D1 15:00', 'Return'],
  ],
  data: [
    ['Food', 50],
    ['Reserve', 25],
  ],
}
const turn = { ...base, composition: JSON.stringify(draft) }
const photo = {
  url: 'https://commons.wikimedia.org/wiki/File:Blue_Lagoon.jpg',
  title: topic,
  preview:
    'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Blue_Lagoon.jpg/960px-Blue_Lagoon.jpg',
}
const video = { title: topic, url: 'https://youtu.be/6dMAls1xx73' }
const pdf = { title: topic, url: 'https://example.org/guide.pdf' }
const signal = () => new AbortController().signal

test('Only short public terms are suggested and no manual file data is needed', () => {
  assert.deepEqual(suggestMedia('Visit Blue Lagoon. Find images, videos and PDF.'), {
    keywords: topic,
    targets: ['PDF', 'Image', 'YouTube'],
  })
  assert.equal(suggestMedia('See person@example.org and Blue Lagoon').keywords, '')
  assert(related('Lac Léman', 'Day on Lac Leman'))
  assert(!related('Blue Lagoon', 'Blue doors'))
})
test('Commons catalogue strips author markup, checks origin and uses the returned thumbnail', () => {
  const row = {
    title: 'File:Blue Lagoon.jpg',
    imageinfo: [
      {
        descriptionurl: photo.url,
        thumburl: photo.preview,
        mime: 'image/jpeg',
        extmetadata: { Artist: { value: '<b>Photographer</b>' }, LicenseShortName: { value: 'CC BY' } },
      },
    ],
  }
  const list = commonsResults({ query: { pages: { row } } }, topic)
  assert.equal(list[0].credit, 'Photographer')
  assert.equal(resource(list[0])?.preview, photo.preview)
  row.imageinfo[0].thumburl = 'https://invalid.example/file.jpg'
  assert.equal(commonsResults({ query: { pages: { row } } }, topic).length, 0)
})
test('Never auto-probe a private image or treat publisher PDF links as downloaded files', async () => {
  assert.equal(await probe({ ...photo, url: 'https://localhost/private.jpg' }, signal()), undefined)
  assert.equal(await probe({ ...photo, url: 'https://example.org/file.jpg' }, signal()), undefined)
  assert.equal((await probe(pdf, signal()))?.state, 'PDF link')
})
test('Two independent searches use only the approved topic and only matching citations become assets', async () => {
  let requests = 0
  const results = await scout(
    base,
    topic,
    ['YouTube', 'PDF'],
    async (input) => {
      requests++
      assert(!JSON.stringify(input).includes('Private'))
      assert.equal(input.context, '')
      assert.deepEqual(input.history, [])
      assert(input.prompt.includes(topic))
      const item = input.prompt.includes('filetype:pdf') ? pdf : video
      return {
        answer: 'Blue Lagoon [W1]',
        links: [item, { title: topic, url: 'https://example.org/other.pdf' }],
      }
    },
    signal(),
    async (l) => ({ ...l, state: l === pdf ? 'PDF link' : 'Thumbnail loaded' }),
  )
  assert.equal(requests, 2)
  assert.deepEqual(
    results.assets.map((l) => l.url),
    [video.url, pdf.url],
  )
  assert(!results.issues.length)
})
test('Tools off send nothing. Unavailable previews stay gaps. Cancellation propagates.', async () => {
  let n = 0
  const ask = async () => {
    n++
    throw Error('Down')
  }
  await scout(turn, '', ['PDF', 'Image'], ask, signal())
  assert.equal(n, 0)
  const miss = await scout(turn, topic, ['YouTube'], ask, signal())
  assert(!miss.assets.length && miss.issues.length === 1)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(scout(turn, topic, ['YouTube'], ask, controller.signal))
  assert.equal(n, 1)
})
test('Source counts include validated media without adding invented web evidence', () => {
  const assets: MediaLead[] = [
    { ...photo, state: 'Photo loaded' },
    { ...pdf, state: 'PDF link' },
    { ...video, state: 'Thumbnail loaded' },
  ]
  const plan = researchPlan({ ...turn, assets })
  assert.deepEqual(plan.summary, { Web: 1, Document: 0, Image: 1, PDF: 1, YouTube: 1 })
  assert.equal(plan.links.length, 1)
  const b = plan.pages[0]
  assert.equal(b.cards.filter((c) => c.meta?.assetState).length, 3)
  assert(!b.cards.some((c) => c.meta?.plannedAsset))
  assert(b.cards.filter((c) => c.meta?.assetState).every((c) => b.edges.some((e) => e.to === c.id)))
})
test('Each act owns its scenes, local evidence and nested shots. Act order survives layout.', () => {
  const { board, defects } = composeBoard(turn)
  const scenes = board.cards.filter((c) => c.kind === 'scene')
  const frame = (id?: string) => board.cards.find((c) => c.id === id)!
  assert.deepEqual(
    scenes.map((s) => frame(s.groupId).title.split('/').at(-1)?.trim()),
    ['Opening', 'Discovery', 'Discovery', 'Closing'],
  )
  assert(scenes.every((s, i) => !i || s.x > scenes[i - 1].x))
  assert.equal(board.cards.find((c) => c.kind === 'source')?.groupId, scenes[1].groupId)
  assert(board.cards.filter((c) => c.parentId).every((c) => c.groupId === frame(c.parentId).groupId))
  assert.match(defects.join(' '), /breakfast/)
  assert.match(defects.join(' '), /Day 2/)
  assert.match(defects.join(' '), /gap from/)
  assert.match(defects.join(' '), /totals differ/)
})
test('Cross-region duplicates share a card without dropping their original labels', () => {
  const links = ['hk', 'uk'].map((region) => ({
    title: 'Report',
    url: 'https://' + region + '.trip.com/moments/detail/lake-123456789/',
  }))
  assert.equal(recordKey(links[0]), recordKey(links[1]))
  const { board } = composeBoard({ ...turn, answer: 'Report [W1] [W2]', links })
  assert.equal(board.cards.filter((c) => c.kind === 'source').length, 1)
  assert.match(board.cards.find((c) => c.kind === 'source')!.title, /W2.*W1/)
})
test('Use one optional repair only and reject a downgrade or broken JSON', async () => {
  for (const [enabled, result, accepted] of [
    [false, {}, false],
    [
      true,
      {
        data: [
          ['Food', 300],
          ['Reserve', 50],
        ],
      },
      true,
    ],
    [
      true,
      {
        scene: [],
        data: [
          ['Food', 300],
          ['Reserve', 50],
        ],
      },
      false,
    ],
    [true, null, false],
  ] as const) {
    let calls = 0
    const answer = await prepareComposition(
      base,
      async (request) => {
        assert(request.prompt.length <= 4000)
        calls++
        return calls === 1 ? turn.composition : result ? JSON.stringify(result) : 'invalid'
      },
      enabled,
      signal(),
      () => {},
    )
    assert.equal(calls, enabled ? 2 : 1)
    assert.equal(answer.composition !== turn.composition, accepted)
  }
})
test('All three providers keep the selected model for tool-free layout and repair', () => {
  for (const id of ['openai', 'deepseek', 'anthropic'] as const) {
    const { payload } = chatRequest({ id, model: 'chosen-model', key: 'unused' }, compositionInput(turn))
    assert.equal(payload.model, 'chosen-model')
    assert.equal(payload.tools, undefined)
    assert.equal(payload.max_completion_tokens || payload.max_tokens, 6200)
    assert.equal(!!payload.response_format, id !== 'anthropic')
  }
})
