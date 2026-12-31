import type { Route } from './wires'
export type Kind =
 | 'palette' | 'chart' | 'data'
  | 'note'
  | 'source'
  | 'image'
  | 'video'
  | 'pdf'
  | 'task'
  | 'group'
  | 'timeline'
  | 'quote'
  | 'clip'
  | 'scene'
  | 'shot'
  | 'story'
  | 'question'
  | 'claim'
  | 'audio'
  | 'reference'
export type Card = {
  id: string
  kind: Kind
  title: string
  body: string
  x: number
  y: number
  w: number
  h: number
  color?: string
  parentId?: string
  groupId?: string
  locked?: boolean
  done?: boolean
  collapsed?: boolean
  url?: string
  media?: string
  mediaType?: 'image' | 'video' | 'pdf' | 'audio'
  assetId?: string
  speaker?: string
  start?: number
  end?: number
  translation?: string
  tags?: string[]
  meta?: Record<string, unknown>
}
export type Point = { x: number; y: number }
export type Edge = {
  id: string
  from: string
  to: string
  label?: string
  c1?: Point
  c2?: Point
  route?: Route
  mapRoute?: Route
}
export type ImportResult = {
  title: string
  cards: Card[]
  edges: Edge[]
  warnings: string[]
  source: string
  viewport?: { x: number; y: number; zoom: number }
}
export const uid = () =>
  globalThis.crypto?.randomUUID?.() || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2)
export function card(p: Partial<Card> = {}): Card {
  return { id: uid(), kind: 'note', title: '', body: '', x: 0, y: 0, w: 268, h: 176, ...p }
}
export type View = 'canvas' | 'map' | 'table' | 'mood' | 'flow'
export type Output = 'csv' | 'firstcut' | 'transcriber'
export type Plan = {
  title: string
  view: Exclude<View, 'flow'>
  filters: string[]
  outputs: Output[]
  notes: { title: string; body: string; parent?: number; sourceIds?: string[] }[]
}
export type Flow = {
  analyze?: boolean
  prompt: string
  plan: Plan
  provider: string
  inputIds: string[]
  ids: string[]
  step: number
  log: string[]
  input?: 'firstcut' | 'transcriber'
}
export type Board = {
  id: string
  title: string
  cards: Card[]
  edges: Edge[]
  flow?: Flow
  updated: number
  version: 2
}
export const fresh = (title = 'Untitled board'): Board => ({
  id: uid(),
  title,
  cards: [],
  edges: [],
  version: 2,
  updated: Date.now(),
})
export const kinds: Kind[] = ['palette','chart','data',
  'note',
  'question',
  'claim',
  'task',
  'source',
  'image',
  'video',
  'audio',
  'pdf',
  'quote',
  'clip',
  'story',
  'scene',
  'shot',
  'reference',
  'group',
  'timeline',
]
export const fmt = (n?: number) =>
  n == null
    ? ''
    : new Date((Math.max(0, n) % 86400) * 1000)
        .toISOString()
        .slice(11, 23)
        .replace(/^00:/, '')
        .replace(/\.000$/, '')
export const time = (c: Card) =>
  c.start == null ? '' : fmt(c.start) + (c.end == null ? '' : ' – ' + fmt(c.end))
export const titleOf = (c: Card) =>
  c.title || c.body.split('\n')[0]?.slice(0, 80) || c.kind[0].toUpperCase() + c.kind.slice(1)
export const isAxis = (c: Card) => c.kind === 'timeline' && !!c.meta?.direction
export const web = (value: unknown) => {
  try {
    const u = new URL(String(value))
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ''
  } catch {
    return ''
  }
}
export const clip = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
export function branch(cards: Card[], ids: string[]) {
  const links = new Map<string, string[]>()
  for (const c of cards)
    if (c.parentId) {
      const a = links.get(c.parentId) || []
      a.push(c.id)
      links.set(c.parentId, a)
    }
  const out = new Set(ids)
  for (const id of out) for (const k of links.get(id) || []) out.add(k)
  return out
}
export function remap(cards: Card[], edges: Edge[], dx = 30, dy = 30, sameBoard = false) {
  const m = new Map(cards.map((c) => [c.id, uid()]))
  const ref = (key: unknown) =>
    typeof key === 'string' ? m.get(key) || (sameBoard ? key : undefined) : undefined
  const metadata = (c: Card) => {
    if (!c.meta) return c.meta
    const { events, timestamps, sourceId } = c.meta
    const meta = { ...c.meta }
    if (typeof sourceId === 'string' && m.has(sourceId)) meta.sourceId = m.get(sourceId)
    if (Array.isArray(events))
      meta.events = events.map((t) => ({
        ...t,
        id: uid(),
        cardIds: Array.isArray(t?.cardIds) ? t.cardIds.map(ref).filter(Boolean) : [],
      }))
    if (Array.isArray(timestamps))
      meta.timestamps = timestamps.map((t) => ({ ...t, id: uid(), linkedGroupId: ref(t?.linkedGroupId) }))
    return meta
  }
  return {
    cards: cards.map((c) => ({
      ...c,
      id: m.get(c.id)!,
      parentId: ref(c.parentId),
      groupId: c.groupId === '' ? '' : ref(c.groupId),
      x: c.x + dx,
      y: c.y + dy,
      meta: metadata(c),
    })),
    edges: edges
      .filter((e) => m.has(e.from) && m.has(e.to))
      .map((e) => ({
        ...e,
        id: uid(),
        from: m.get(e.from)!,
        to: m.get(e.to)!,
        c1: e.c1 && { x: e.c1.x + dx, y: e.c1.y + dy },
        c2: e.c2 && { x: e.c2.x + dx, y: e.c2.y + dy },
      })),
  }
}
export function bounds(cards: Card[]) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const c of cards) {
    l = Math.min(l, c.x)
    t = Math.min(t, c.y)
    r = Math.max(r, c.x + c.w)
    b = Math.max(b, c.y + c.h)
  }
  return cards.length ? { x: l, y: t, w: r - l, h: b - t } : { x: 0, y: 0, w: 1, h: 1 }
}
export function grid(cards: Card[], cols = 4) {
  let top = 0,
    bottom = 0
  return cards.map((c, i) => {
    if (i % cols === 0) top = bottom
    bottom = Math.max(bottom, top + c.h + 32)
    return { ...c, x: (i % cols) * 332, y: top, w: Math.min(300, c.w) }
  })
}
// Lay out a forest without overwriting freeform card positions. Cycles become extra roots.
export function tree(cards: Card[], edges: Edge[]) {
  const by = new Map(cards.map((c) => [c.id, c])),
    parents = new Map<string, string>(),
    children = new Map<string, Card[]>()
  for (const c of cards) if (c.parentId && by.has(c.parentId)) parents.set(c.id, c.parentId)
  for (const e of edges) if (!parents.has(e.to) && by.has(e.from) && by.has(e.to)) parents.set(e.to, e.from)
  for (const c of cards) {
    const pid = parents.get(c.id)
    if (pid) {
      const list = children.get(pid) || []
      list.push(c)
      children.set(pid, list)
    }
  }
  const out: Card[] = [],
    seen = new Set<string>(),
    visible = new Set<string>()
  let top = 0
  function visit(n: Card, depth = 0, hidden = false): number | undefined {
    if (seen.has(n.id) || depth > 120) return
    seen.add(n.id)
    const ys: number[] = []
    for (const child of children.get(n.id) || []) {
      const y = visit(child, depth + 1, hidden || !!n.collapsed)
      if (y != null) ys.push(y)
    }
    if (hidden) return
    const h = n.mediaType === 'image' ? 166 : 120
    const y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : top + h / 2
    if (!ys.length) top += h + 36
    out.push({ ...n, x: depth * 366, y: y - h / 2, w: 268, h })
    visible.add(n.id)
    return y
  }
  for (const n of cards)
    if (!parents.has(n.id)) {
      visit(n)
      top += 40
    }
  for (const n of cards) if (!seen.has(n.id)) visit(n)
  const mapEdges = edges
    .filter((e) => visible.has(e.from) && visible.has(e.to))
    .map((e) => ({ ...e, c1: undefined, c2: undefined }) as Edge)
  const linked = new Set(mapEdges.map((e) => e.from + '|' + e.to))
  for (const [to, from] of parents)
    if (visible.has(to) && visible.has(from) && !linked.has(from + '|' + to))
      mapEdges.push({ id: 'parent' + to, from, to })
  return { cards: out, edges: mapEdges, children }
}

// Keep a toolbar-created card near the camera centre without covering source material.
// Check only the two lines through the proposed centre, even on very large boards.
export function openPosition(cards: Card[], n: Card, gap = 38): Point {
  const spans: Record<'x' | 'y', [number, number][]> = { x: [], y: [] }
  for (const c of cards) {
    const l = c.x - n.w - gap,
      r = c.x + c.w + gap,
      t = c.y - n.h - gap,
      b = c.y + c.h + gap
    if (t < n.y && n.y < b) spans.x.push([l, r])
    if (l < n.x && n.x < r) spans.y.push([t, b])
  }
  const best = { x: n.x, y: n.y }
  let min = Infinity
  for (const axis of ['y', 'x'] as const) {
    const start = n[axis]
    let lo = Infinity,
      hi = -Infinity
    for (const [a, b] of spans[axis].sort((a, b) => a[0] - b[0])) {
      if (a >= hi) {
        if (lo < start && start < hi) break
        lo = a
      }
      hi = Math.max(hi, b)
    }
    if (!(lo < start && start < hi)) return { x: n.x, y: n.y }
    for (const value of [lo, hi]) {
      const cost = Math.abs(start - value)
      if (cost < min) {
        min = cost
        best.x = n.x
        best.y = n.y
        best[axis] = value
      }
    }
  }
  return best
}
