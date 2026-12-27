import test from 'node:test'
import assert from 'node:assert/strict'
import { card } from '../src/model.ts'
import { exportTranscriber, importTranscriber, isTranscriber } from '../src/transcriber.ts'

const segment = (id: string, text: string, start: number, end: number) => ({
  id,
  textOverride: text,
  startOverride: start,
  endOverride: end,
  ws: null,
  we: null,
})
function sample() {
  return {
    format: 'transcriber-project',
    version: 1,
    project: {
      ui: { projectName: '沿海城市' },
      discussion: { threads: [{ text: 'private-message' }] },
      media: {
        source1: {
          name: 'interview.mov',
          type: 'local',
          duration: 62,
          startTc: '01:00:00:00',
          url: 'blob:private-video',
          pcm: { data: 'private-audio' },
          drive: { id: 'private-identity' },
          words: [
            { t: '新', s: 0, e: 0.3, sp: 'S1' },
            { t: '加坡', s: 0.31, e: 1, sp: 'S1' },
            { t: '港', s: 1, e: 2, sp: 'S1' },
          ],
          cues: [
            { id: 'a', ws: 0, we: 1 },
            { id: 'b', ws: 2, we: 2, startOverride: 1.1, textOverride: '港口' },
            { ...segment('c', 'Next speaker.', 3, 4), speaker: 'Lily' },
          ],
          // Separate translation covers two cues. No ordinal alignment.
          cuesB: [segment('tr_B', 'Singapore harbour', 0, 2), segment('solo_B', 'Only on B', 14, 15)],
          clips: [{ id: 'cl', in: 0, out: 2, label: 'Opening', shot: 'Interview', tags: 'city,海港' }],
        },
      },
      rows: [
        {
          id: 'r',
          label: 'Cold open',
          cards: [
            {
              id: 's',
              kind: 'cue',
              assetKey: 'source1',
              cueRefs: ['a', 'b'],
              cueTrack: 'A',
              sourceCueRefs: ['a', 'b'],
              label: 'Interview',
              col: 'video',
            },
          ],
        },
      ],
      mtl: {
        tracks: [{ id: 'V1', name: 'Main' }],
        clips: [{ id: 'm', trackId: 'V1', assetKey: 'source1', pin: 30, pout: 32, sin: 0, sout: 2 }],
      },
    },
  }
}

test('Transcriber V2 resolves word ranges, overrides, speakers and both independent tracks', () => {
  const raw = sample()
  assert.ok(isTranscriber(raw))
  const result = importTranscriber(raw, 'backup.transcriber.json')
  assert.equal(result.title, '沿海城市')
  const quotes = result.cards.filter((c) => c.kind === 'quote')
  assert.equal(quotes.length, 3)
  assert.equal(quotes[0].body, '新加坡\n港口')
  assert.equal(quotes[0].translation, 'Singapore harbour')
  assert.equal(quotes[0].speaker, 'Speaker 1')
  assert.deepEqual(quotes[0].meta?.cueRefs, ['a', 'b'])
  assert.deepEqual(quotes[0].meta?.cueRefsB, ['tr_B'])
  assert.deepEqual(quotes[0].meta?.sourceStartTC, '01:00:00:00')
  assert.equal((quotes[0].meta?.cues as { start: number }[])[1].start, 1.1)
  assert.equal(quotes[1].speaker, 'Lily')
  assert.equal(quotes[2].meta?.track, 'B')
  assert.equal(quotes[2].body, 'Only on B')
  assert.ok(result.warnings.some((w) => /audio/.test(w)))
  assert.doesNotMatch(JSON.stringify(result), /private-|blob:/)
  assert.equal(result.cards.length - 1, result.edges.length)
  const ids = new Set(result.cards.map((c) => c.id))
  assert.equal(ids.size, result.cards.length)
  for (const e of result.edges) assert.ok(ids.has(e.from) && ids.has(e.to))
})

test('Source clips, Story and edit positions remain distinct', () => {
  const { cards } = importTranscriber(sample(), 'test.json')
  const story = cards.find((c) => c.kind === 'story')!
  assert.equal(story.body, '新加坡\n港口')
  assert.deepEqual([story.start, story.end], [0, 2])
  const source = cards.find((c) => c.meta?.clipId === 'cl')!
  assert.equal(source.kind, 'clip')
  assert.deepEqual(source.tags, ['Interview', 'city', '海港'])
  const sequence = cards.find((c) => c.meta?.timelineClipId === 'm')!
  assert.deepEqual(
    [sequence.start, sequence.end, sequence.meta?.projectIn, sequence.meta?.projectOut],
    [0, 2, 30, 32],
  )
  assert.equal(sequence.meta?.sourceId, story.meta?.sourceId)
})

test('New Story project includes only chosen source excerpts, never media or private discussion', () => {
  const clip = importTranscriber(sample(), 'test.json').cards.find((c) => c.meta?.clipId === 'cl')!
  const result = exportTranscriber([clip, card({ title: 'Context', body: 'Check the figures' })], 'Draft')
  const p = result.project
  assert.equal(result.format, 'transcriber-project')
  assert.equal(p.rows.length, 2)
  assert.equal(p.rows[1].cards[0].kind, 'generic')
  const shot = p.rows[0].cards[0]
  const asset = p.media[shot.assetKey]
  assert.equal(asset.name, 'interview.mov')
  assert.equal(asset.offline, true)
  assert.equal(asset.cues.length, 2)
  assert.equal(asset.cuesB.length, 1)
  assert.equal(asset.clips[0].id, shot.libraryClipId)
  assert.deepEqual(
    shot.cueRefs,
    asset.cues.map((l: any) => l.id),
  )
  assert.doesNotMatch(JSON.stringify(result), /private-|Next speaker|Only on B|blob:/)
  const round = importTranscriber(JSON.parse(JSON.stringify(result)), 'new.transcriber.json')
  assert.equal(round.cards.find((c) => c.kind === 'story')?.body, '新加坡\n港口')
  const changed = exportTranscriber([{ ...clip, body: 'Production paraphrase' }], 'Draft').project
  assert.equal(changed.rows[0].cards[0].bodyManual, true)
  assert.equal(Object.values(changed.media)[0].cues.length, 0)
  assert.throws(() => exportTranscriber([], 'Draft'), /Select/)
})

test('Word-only recording and older Story Assembly snapshots', () => {
  const v2 = sample()
  v2.project.media.source1.cues = []
  const words = importTranscriber(v2, 'words.json').cards.find((c) => c.kind === 'quote')!
  assert.equal(words.body, '新加坡港')
  const legacy = {
    type: 'transcriber_story_assembly',
    version: 3,
    mediaPool: {
      assetStates: {
        s: {
          baseName: 'interview',
          transcriptA: [{ id: 'line1', text: 'Café', start: 3, end: 4 }],
          timelineClips: [{ id: 'cl', start: 3, end: 4, label: 'Intro' }],
        },
      },
    },
    storyRows: [
      {
        id: 'row',
        cards: [{ media_pool_key: 's', start: 3, end: 4, body: 'Edited story', bodyHtml: 'private-html' }],
      },
    ],
  }
  const old = importTranscriber(legacy, 'story.json')
  assert.equal(old.cards.find((c) => c.kind === 'quote')?.body, 'Café')
  assert.equal(old.cards.find((c) => c.kind === 'clip')?.body, 'Café')
  assert.equal(old.cards.find((c) => c.kind === 'story')?.body, 'Edited story')
  assert.doesNotMatch(JSON.stringify(old), /private-html/)
})

test('Long projects retain exact cue anchors while grouping short consecutive captions', () => {
  const cues = Array.from({ length: 7200 }, (_, i) => segment('cue' + i, '短句' + i, i, i + 0.9))
  const p = {
    format: 'transcriber-project',
    version: 1,
    project: { rows: [], media: { a: { name: 'long.wav', cues } } },
  }
  const result = importTranscriber(p, 'long.transcriber.json')
  const quotes = result.cards.filter((c) => c.kind === 'quote')
  assert.ok(quotes.length < 500)
  assert.deepEqual(
    quotes.flatMap((c) => c.meta?.cueRefs),
    cues.map((c) => c.id),
  )
  assert.equal(result.title, 'long')
})

test('Invalid inputs fail clearly and removed links retain authored text with a warning', () => {
  assert.equal(isTranscriber({ rows: [] }), false)
  assert.throws(
    () => importTranscriber({ format: 'transcriber-project', version: 7 }, 'test'),
    /Unsupported/,
  )
  assert.throws(() => importTranscriber({ format: 'transcriber-project', version: 1 }, 'test'), /missing/)
  const result = importTranscriber(
    {
      format: 'transcriber-project',
      version: 1,
      project: {
        media: {},
        rows: [
          {
            id: 'r',
            cards: [{ kind: 'clip', assetKey: 'missing', body: 'Remember this', cueRefs: ['x'] }],
          },
        ],
      },
    },
    'test',
  )
  assert.ok(result.warnings.length)
  assert.equal(result.cards.find((c) => c.kind === 'story')?.body, 'Remember this')
})

test('Deleted or partially missing Story links never substitute time-overlapping dialogue', () => {
  const incoming = sample()
  const source = incoming.project.rows[0].cards[0]
  const draft = 'Original interview excerpt'
  const snapshots = [
    {
      ...source,
      id: 'missing',
      cueRefs: ['old'],
      sourceCueRefs: ['old'],
      rangeMode: 'manual',
      sin: 0,
      sout: 2,
      body: draft,
    },
    {
      ...source,
      id: 'partial',
      cueRefs: ['a', 'old'],
      sourceCueRefs: ['a', 'old'],
      rangeMode: 'cues',
      sin: 0,
      sout: 2,
      body: draft,
    },
    {
      ...source,
      id: 'removed',
      cueRefs: ['old'],
      sourceCueRefs: ['old'],
      rangeMode: 'manual',
      sin: 0,
      sout: 2,
      body: '',
    },
  ]
  incoming.project.rows[0].cards = snapshots
  const result = importTranscriber(incoming, 'fixture.json')
  const stories = result.cards.filter((c) => c.kind === 'story')
  assert.ok(result.warnings.some((w) => w.includes('incomplete')))
  assert.deepEqual(
    stories.map((c) => c.body),
    [draft, draft, ''],
  )
  for (const s of stories) {
    assert.deepEqual([s.start, s.end], [0, 2])
    assert.equal(s.meta?.missingCueRefs, true)
    assert.equal(s.meta?.cues, undefined)
    assert.equal(s.translation, undefined)
    assert.ok(s.tags?.includes('Check source'))
  }
  // Export alongside a current quote from the same recording. Reloading the
  // manual text must not reattach a caption based on its timestamp.
  const current = result.cards.find((c) => c.kind === 'quote')!
  const saved = exportTranscriber([stories[0], current], 'Draft')
  const restored = importTranscriber(saved, 'restored.json').cards.find((c) => c.kind === 'story')!
  assert.equal(restored.body, draft)
  assert.equal(restored.translation, undefined)
  assert.equal(restored.meta?.cues, undefined)
})
