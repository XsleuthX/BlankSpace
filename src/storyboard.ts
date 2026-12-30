import { card, type Card, type Edge, type Board } from './model'
import { groupLocks, isLocked } from './groups'

export function withShots(cards: Card[], ids: string[]) {
  const selected = new Set(ids),
    parents = new Set(cards.filter((c) => c.kind === 'scene' && selected.has(c.id)).map((c) => c.id))
  for (const c of cards) if (c.kind === 'shot' && c.parentId && parents.has(c.parentId)) selected.add(c.id)
  return selected
}
// Shots remain addressable for First Cut, tables, asset views and legacy documents.
// The canvas renders a sequence in place of the child cards and their old tree links.
export function storyboardView(cards: Card[], edges: Edge[]) {
  const scenes = new Map<string, Card[]>()
  for (const c of cards) if (c.kind === 'scene') scenes.set(c.id, [])
  const owner = new Map<string, string>()
  for (const c of cards)
    if (c.kind === 'shot' && c.parentId && scenes.has(c.parentId)) {
      scenes.get(c.parentId)!.push(c)
      owner.set(c.id, c.parentId)
    }
  if (!owner.size) return { cards, edges, scenes, owner }
  const links = edges.flatMap((e) => {
    const from = owner.get(e.from) || e.from,
      to = owner.get(e.to) || e.to
    if (from === to) return []
    return [from === e.from && to === e.to ? e : { ...e, from, to, c1: undefined, c2: undefined }]
  })
  return { cards: cards.filter((c) => !owner.has(c.id)), edges: links, scenes, owner }
}

export function newShot(scene: Card): Card {
  return card({
    kind: 'shot',
    parentId: scene.id,
    x: scene.x + scene.w + 38,
    y: scene.y,
    w: 300,
    h: 214,
    meta: { duration: 5 },
  })
}

export function moveShot(board: Board, id: string, before: string) {
  const from = board.cards.find((c) => c.id === id)
  if (from?.kind !== 'shot' || !from.parentId || id === before) return board
  const scene = board.cards.find((c) => c.id === from.parentId)
  const locks = groupLocks(board.cards)
  if (scene?.kind !== 'scene' || isLocked(scene, locks)) return board
  const slots = board.cards
    .map((c, i) => (c.kind === 'shot' && c.parentId === scene.id ? i : -1))
    .filter((i) => i >= 0)
  const list = slots.map((i) => board.cards[i]),
    a = list.indexOf(from),
    b = list.findIndex((c) => c.id === before)
  if (b < 0 || list.slice(Math.min(a, b), Math.max(a, b) + 1).some((c) => isLocked(c, locks))) return board
  list.splice(a, 1)
  list.splice(b, 0, from)
  const cards = board.cards.slice()
  slots.forEach((slot, i) => {
    cards[slot] = { ...list[i], meta: { ...list[i].meta, shotIndex: i + 1 } }
  })
  return { ...board, cards }
}
export function importedLayout(cards: Card[]) {
  const parents = cards.filter((c) => c.kind === 'scene')
  return cards.map((c) => {
    const i = parents.findIndex((p) => p.id === (c.kind === 'shot' ? c.parentId : c.id))
    if (i < 0) return c
    return {
      ...c,
      x: (i % 2) * 760,
      y: Math.floor(i / 2) * 380,
      ...(c.kind === 'scene' ? { w: 710, h: 330 } : { w: 296, h: 215 }),
    }
  })
}
