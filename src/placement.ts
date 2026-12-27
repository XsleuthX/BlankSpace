import { isFrame } from './groups'
import type { Card, Point } from './model'

const gap = 32

export function childPosition(cards: Card[], parent: Card, child: Card): Point {
  const x = parent.x + parent.w + 92
  let y = parent.y
  const skip = new Set([parent.id, child.id])
  if (parent.groupId) {
    // These frames will expand around the child. Their other members still count.
    const index = new Map(cards.map((c) => [c.id, c]))
    let id: string | undefined = parent.groupId
    while (id && !skip.has(id)) {
      const frame = index.get(id)
      if (!frame || !isFrame(frame)) break
      skip.add(id)
      id = frame.groupId
    }
  }

  const column: Card[] = []
  for (const c of cards) {
    if (skip.has(c.id)) continue
    if (c.parentId === parent.id) y = Math.max(y, c.y + c.h + gap)
    if (c.x < x + child.w && c.x + c.w > x) column.push(c)
  }
  // Sweep down once, stopping at the first opening tall enough for the entire card.
  for (const c of column.sort((a, b) => a.y - b.y)) {
    if (y + child.h + gap <= c.y) break
    y = Math.max(y, c.y + c.h + gap)
  }
  return { x, y }
}
