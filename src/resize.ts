import { clip, isAxis, tree, type Card, type Edge } from './model'
import { isFrame, isLocked, touchesFrame } from './groups'

export type Size = Pick<Card, 'w' | 'h'>
export const sizeLimit = 1_000_000

export function canResize(c: Card, map: boolean, locks?: ReadonlyMap<string, Card>) {
  return !isLocked(c, locks) && (map || !(isFrame(c) && c.meta?.folded))
}

export function minimumSize(c: Card, map: boolean, cards: Card[] = []): Size {
  if (map) return { w: 150, h: c.mediaType === 'image' ? 108 : 76 }
  if (isFrame(c)) {
    // Normal members can leave the frame. An individually locked member
    // must stay attached, so allow shrinking only as far as its near edge.
    const size = { w: 240, h: 108 }
    for (const n of cards) {
      if (!n.locked || n.groupId !== c.id || !touchesFrame(n, c)) continue
      size.w = Math.max(size.w, Math.ceil(n.x - c.x))
      size.h = Math.max(size.h, Math.ceil(n.y - c.y))
    }
    return size
  }
  if (isAxis(c)) return c.meta?.direction === 'v' ? { w: 2, h: 64 } : { w: 64, h: 2 }
  if (c.kind === 'scene') return { w: 268, h: 190 }
  if (c.kind === 'timeline') return { w: 320, h: 220 }
  if (c.kind === 'pdf' || c.mediaType === 'pdf') return { w: 230, h: 175 }
  if (c.kind === 'video' || c.mediaType === 'video') return { w: 222, h: 155 }
  if (c.kind === 'audio' || c.mediaType === 'audio') return { w: 210, h: 128 }
  if (c.kind === 'image' || c.mediaType === 'image') return { w: 128, h: 108 }
  return { w: 145, h: 80 }
}

// Preserve untouched fractional dimensions on legacy boards and coerce the
// edited dimension only. A resize never changes a card's top-left corner.
export function resizePatch(
  c: Card,
  desired: Size,
  min: Size,
  map: boolean,
  locks?: ReadonlyMap<string, Card>,
): Partial<Card> {
  const dimension = (value: number, before: number, floor: number) =>
    Number.isFinite(value) && value !== before
      ? clip(Math.round(value), floor, Math.max(sizeLimit, before, floor))
      : before
  const w = dimension(desired.w, c.w, min.w)
  const h = dimension(desired.h, c.h, min.h)
  if (!canResize(c, map, locks) || (w === c.w && h === c.h)) return {}
  if (!map && isAxis(c) && Array.isArray(c.meta?.timestamps)) {
    // Classic timelines store absolute marker positions, unlike modern timelines.
    const timestamps = c.meta.timestamps.map((t) => {
      if (!t || typeof t !== 'object') return t
      const key = c.meta?.direction === 'v' ? 'y' : 'x'
      const scale = key === 'x' ? w / c.w : h / c.h
      return Number.isFinite(t[key]) ? { ...t, [key]: t[key] * scale } : t
    })
    return { w, h, meta: { ...c.meta, timestamps } }
  }
  return { w, h }
}

export function dragSize(
  c: Card,
  dx: number,
  dy: number,
  zoom: number,
  min: Size,
  map: boolean,
  locks?: ReadonlyMap<string, Card>,
) {
  return resizePatch(c, { w: c.w + dx / zoom, h: c.h + dy / zoom }, min, map, locks)
}

export function mapSizePatch(c: Card, patch: Partial<Card>, locks?: ReadonlyMap<string, Card>) {
  if (!canResize(c, true, locks) || patch.w == null || patch.h == null) return {}
  return { meta: { ...c.meta, mapSize: { w: patch.w, h: patch.h } } }
}

// Map sizes are stored separately from freeform canvas bounds. Keep the
// standard tree positions until an enlarged node needs additional space.
export function sizedTree(cards: Card[], edges: Edge[]) {
  const layout = tree(cards, edges)
  if (!layout.cards.some((c) => c.meta?.mapSize)) return layout
  const columns = new Map<number, Card[]>()
  for (const c of layout.cards) {
    const list = columns.get(c.x) || []
    list.push(c)
    columns.set(c.x, list)
    const size = c.meta?.mapSize as Partial<Size> | undefined
    if (!size || typeof size.w !== 'number' || typeof size.h !== 'number') continue
    // A locked node still displays its saved dimensions.
    Object.assign(
      c,
      resizePatch({ ...c, locked: false }, { w: size.w, h: size.h }, minimumSize(c, true), true),
    )
  }
  let left = -Infinity
  for (const [x, items] of [...columns].sort((a, b) => a[0] - b[0])) {
    const start = Math.max(x, left)
    let next = -Infinity
    for (const c of items.sort((a, b) => a.y - b.y)) {
      c.x = start
      c.y = Math.max(c.y, next)
      next = c.y + c.h + 36
      left = Math.max(left, c.x + c.w + 98)
    }
  }
  return layout
}
