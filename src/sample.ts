import { card, fresh, uid, type Board } from './model'
import city from './tokyo-0.webp'
import cook from './tokyo-1.webp'
import train from './tokyo-2.webp'
import lantern from './tokyo-3.webp'
export const frames: Record<string, string> = { city, cook, train, lantern }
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
      h: 198,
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
