import { card, fresh, uid, type Board, type Card } from './model'
import city from './tokyo-0.webp'
import cook from './tokyo-1.webp'
import train from './tokyo-2.webp'
import lantern from './tokyo-3.webp'
import studioVideo from '../examples/studio/platform.webm?inline'
import studioAudio from '../examples/studio/platform.mp3?inline'
import studioPoster from '../examples/studio/poster.webp?inline'
import studioPDF from '../examples/studio/field-log.pdf?inline'
export const frames: Record<string, string> = {
  city,
  cook,
  train,
  lantern,
  studioVideo,
  studioAudio,
  studioPDF,
  studioPoster,
}
export function sample(): Board {
  const cards = [
    card({
      kind: 'story',
      title: 'Tokyo after dark',
      body: 'A short documentary about the people who keep the city awake.',
      mediaType: 'image',
      assetId: 'city',
      x: 340,
      y: 41,
      w: 376,
      h: 354,
      meta: { cover: true, credit: 'AI-generated concept frame' },
    }),
    card({
      kind: 'note',
      title: 'The premise',
      body: 'What happens between the last train and the first light? Follow three people through one night in Tokyo.',
      x: 10,
      y: 0,
      w: 262,
      h: 212,
      color: '#fff3bb',
      tags: ['Concept'],
    }),
    card({
      kind: 'image',
      title: 'The last train',
      body: 'Blue hour · Opening shot',
      x: 4,
      y: 285,
      w: 270,
      h: 228,
      mediaType: 'image',
      assetId: 'train',
      meta: { credit: 'AI-generated concept frame' },
    }),
    card({
      kind: 'image',
      title: 'Behind the counter',
      body: 'Late-night ramen shop',
      x: 794,
      y: 1,
      w: 265,
      h: 232,
      mediaType: 'image',
      assetId: 'cook',
      meta: { credit: 'AI-generated concept frame' },
    }),
    card({
      kind: 'task',
      title: 'Production checklist',
      body: '[x] Scout night locations\n[ ] Interview a ramen chef\n[ ] Record street ambience',
      x: 788,
      y: 300,
      w: 273,
      h: 227,
    }),
    card({
      kind: 'reference',
      title: 'Colour palette',
      body: '#112335 #1C6875 #CA3820 #F18E39 #F3D7AE',
      x: 371,
      y: 447,
      w: 314,
      h: 96,
      meta: { palette: true },
    }),
  ]
  cards.slice(1).forEach((c) => (c.parentId = cards[0].id))
  return {
    ...fresh('Tokyo after dark'),
    cards,
    edges: cards.slice(1).map((c) => ({ id: uid(), from: cards[0].id, to: c.id })),
  }
}

// Synthetic excerpts and generated frames. The timecodes refer to an illustrative edit.
export function timelineDemo(): Board {
  const set = sample().cards
  const rowHeight = 240
  const frame = card({
    kind: 'group',
    title: 'Opening sequence',
    body: 'Move this frame with its three cards.',
    x: 0,
    y: 294,
    w: 1010,
    h: rowHeight + 86,
    color: '#7959d9',
    meta: { frame: true },
  })
  const still = { ...set[2], groupId: frame.id, parentId: undefined, x: 24, y: 357, w: 294, h: rowHeight }
  const quote = card({
    kind: 'quote',
    title: 'After the last train',
    speaker: 'Shop owner',
    start: 14.4,
    end: 19.2,
    body: '末班车一走，店里就忙起来了。',
    translation: 'Once the last train leaves, our rush begins.',
    x: 349,
    y: 357,
    w: 310,
    h: rowHeight,
    groupId: frame.id,
    tags: ['Demo interview'],
  })
  const shot = {
    ...set[3],
    kind: 'shot' as const,
    groupId: frame.id,
    parentId: undefined,
    x: 692,
    y: 357,
    w: 294,
    h: rowHeight,
    meta: { ...set[3].meta, duration: 5, shotSize: 'Close-up' },
  }
  const timeline = card({
    kind: 'timeline',
    title: 'Night shift · Rough cut',
    x: 0,
    y: 0,
    h: 256,
    w: 1010,
    meta: {
      timelineMode: 'media',
      fps: 25,
      spacing: 'proportional',
      events: [
        ['00:00:00:00', 'Last train', 'Establish the neighbourhood.', still, '#0d9683'],
        ['00:00:14:10', 'Interview', 'Use the original line and its translation.', quote, '#7550e8'],
        ['00:00:27:00', 'Behind the counter', 'Cut to hands and rising steam.', shot, '#c67a19'],
      ].map(([when, title, detail, node, color]) => ({
        id: uid(),
        when,
        title,
        detail,
        cardIds: [(node as Card).id],
        color,
        url: '',
      })),
    },
  })
  return {
    ...fresh('Tokyo after dark · Timeline demo'),
    cards: [timeline, frame, still, quote, shot],
    edges: [],
  }
}
