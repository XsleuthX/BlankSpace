import type { Card, Point, Edge } from './model'
export const sides = ['top', 'right', 'bottom', 'left'] as const
export type Side = (typeof sides)[number]
export type Route = { start?: Side; end?: Side; bend?: Point }
export function readRoute(value: unknown): Route | undefined {
  const r = value as Route
  if (!r || typeof r !== 'object') return
  const side = (s?: Side) => (s && sides.includes(s) ? s : undefined)
  const b = r.bend
  const bend =
    b && Number.isFinite(b.x) && Number.isFinite(b.y) && Math.max(Math.abs(b.x), Math.abs(b.y)) <= 1e7
      ? { x: b.x, y: b.y }
      : undefined
  return side(r.start) || side(r.end) || bend ? { start: side(r.start), end: side(r.end), bend } : undefined
}
const unit = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
export function port(c: Card, side: Side) {
  const d = unit[side]
  return { x: c.x + ((1 + d.x) * c.w) / 2, y: c.y + ((1 + d.y) * c.h) / 2 }
}
export function wirePath(a: Card, b: Card, e: Edge, map: boolean, r = map ? e.mapRoute : e.route) {
  const dx = b.x + b.w / 2 - a.x - a.w / 2,
    dy = b.y + b.h / 2 - a.y - a.h / 2
  const hor = Math.abs(dx) > Math.abs(dy) * 0.68
  const start = r?.start ?? (hor ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top')
  const end = r?.end ?? (hor ? (dx >= 0 ? 'left' : 'right') : dy >= 0 ? 'top' : 'bottom')
  const s = port(a, start),
    t = port(b, end)
  const ctrl = (side: Side, p: Point) => {
    const d = unit[side],
      len = Math.max(35, Math.min(500, Math.abs(d.x ? t.x - s.x : t.y - s.y) / 2))
    return { x: p.x + d.x * len, y: p.y + d.y * len }
  }
  // A wire entering the contents of a research frame starts on its inside edge.
  const inward = !map && a.meta?.researchTopic && b.groupId === a.id && start === end
  const p = (!map && e.c1) || (inward ? s : ctrl(start, s)),
    q = (!map && e.c2) || (inward ? t : ctrl(end, t))
  const bend = r?.bend ?? { x: 0, y: 0 }
  const cp = (p: Point) => ({ x: p.x + (bend.x * 4) / 3, y: p.y + (bend.y * 4) / 3 })
  const u = cp(p),
    v = cp(q)
  const coord = (p: Point) => p.x + ' ' + p.y
  return {
    sx: s.x,
    sy: s.y,
    ex: t.x,
    ey: t.y,
    mx: (s.x + t.x + 3 * u.x + 3 * v.x) / 8,
    my: (s.y + t.y + 3 * u.y + 3 * v.y) / 8,
    path: 'M ' + coord(s) + ' C ' + coord(u) + ' ' + coord(v) + ' ' + coord(t),
  }
}
export function offset(c: Card): Point {
  const v = c.meta?.mapOffset as Point
  return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : { x: 0, y: 0 }
}
export function shifted(c: Card, x: number, y: number, map: boolean): Partial<Card> {
  if (!map) return { x: c.x + x, y: c.y + y }
  const v = offset(c)
  return { meta: { ...c.meta, mapOffset: { x: v.x + x, y: v.y + y } } }
}
