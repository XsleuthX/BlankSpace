import { bounds, branch, card, type Board, type Card, type Edge } from './model'

// Layout membership is independent of the parent in a story or mind map.
export const isFrame = (c: Card) =>
  c.kind === 'group' && (!!c.meta?.frame || !!c.meta?.legacyGroup || (!c.meta?.app && !c.body))
export function migrateGroups(cards: Card[]) {
  const frames = new Set(cards.filter(isFrame).map((c) => c.id))
  const owners = new Map<string, string>()
  return cards.map((c) => {
    const to = c.groupId ?? (c.parentId && frames.has(c.parentId) ? c.parentId : '')
    if (!to) return c
    let id: string | undefined = to
    while (id && id !== c.id) id = owners.get(id)
    if (id === c.id || !frames.has(to)) return { ...c, groupId: '' }
    owners.set(c.id, to)
    return c.groupId === to ? c : { ...c, groupId: to }
  })
}
export function members(cards: Card[], roots: string[]) {
  const graph = new Map<string, string[]>()
  for (const c of cards)
    if (c.groupId) {
      const list = graph.get(c.groupId) || []
      list.push(c.id)
      graph.set(c.groupId, list)
    }
  const all = new Set(roots)
  for (const k of all) for (const id of graph.get(k) || []) all.add(id)
  return all
}
export function moving(cards: Card[], ids: string[]) {
  const initial = new Set(ids)
  const projects = cards
    .filter((c) => initial.has(c.id) && c.kind === 'group' && !isFrame(c))
    .map((c) => c.id)
  if (projects.length) for (const id of branch(cards, projects)) initial.add(id)
  return members(cards, [...initial])
}
const geometry = (items: Card[]) => {
  const a = bounds(items)
  return { x: a.x - 24, y: a.y - 59, w: Math.max(255, a.w + 48), h: Math.max(116, a.h + 83) }
}
export function fitFrame(cards: Card[], id: string, shrink = false) {
  const included = cards.filter((c) => c.groupId === id)
  if (!included.length) return cards
  const pos = geometry(included)
  return cards.map((c) => {
    if (c.id !== id || c.locked) return c
    const x = Math.min(c.x, pos.x),
      y = Math.min(c.y, pos.y)
    return {
      ...c,
      ...(shrink
        ? pos
        : { x, y, w: Math.max(c.x + c.w, pos.x + pos.w) - x, h: Math.max(c.y + c.h, pos.y + pos.h) - y }),
    }
  })
}
export function fitAncestors(cards: Card[], ids: string[]) {
  const index = new Map(cards.map((c) => [c.id, c]))
  const distances = new Map<string, number>()
  for (const id of ids) {
    let n = index.get(id),
      d = 0
    const seen = new Set<string>()
    while (n && n.groupId && !seen.has(n.groupId)) {
      seen.add(n.groupId)
      d++
      distances.set(n.groupId, Math.max(distances.get(n.groupId) || 0, d))
      n = index.get(n.groupId)
    }
  }
  for (const [key] of [...distances].sort((a, b) => a[1] - b[1])) cards = fitFrame(cards, key)
  return cards
}
export function reassign(cards: Card[], ids: string[], destination: string) {
  const selected = new Set(ids)
  const target = cards.find((c) => c.id === destination)
  if (destination && (!target || !isFrame(target) || target.locked || members(cards, ids).has(destination)))
    return cards
  const locked = new Set(cards.filter((c) => c.locked).map((c) => c.id))
  const next = cards.map((c) => {
    if (c.id === destination && c.meta?.folded) return { ...c, meta: { ...c.meta, folded: false } }
    if (
      !selected.has(c.id) ||
      c.locked ||
      locked.has(c.groupId || '') ||
      (c.groupId && selected.has(c.groupId))
    )
      return c
    return { ...c, groupId: destination }
  })
  return fitAncestors(next, ids)
}
export function frameSelection(cards: Card[], ids: string[], title = 'New group') {
  const set = new Set(ids),
    locked = new Set(cards.filter((c) => c.locked).map((c) => c.id))
  const selected = cards.filter((c) => set.has(c.id) && !c.locked && !locked.has(c.groupId || ''))
  if (!selected.length) throw Error('Select one or more unlocked cards to group.')
  const owners = new Set(selected.map((c) => c.groupId || ''))
  const group = card({
    kind: 'group',
    title,
    groupId: owners.size === 1 ? [...owners][0] : '',
    meta: { frame: true },
    color: '#785be1',
    ...geometry(selected),
  })
  const next = reassign(
    [...cards, group],
    selected.map((c) => c.id),
    group.id,
  )
  return { cards: next, group }
}
export function erase(b: Board, ids: string[]): Board {
  const removed = new Set(ids),
    byId = new Map(b.cards.map((c) => [c.id, c]))
  const cards = b.cards
    .filter((c) => !removed.has(c.id))
    .map((c) => {
      let item = c,
        groupId = c.groupId
      const seen = new Set<string>()
      while (groupId && removed.has(groupId) && !seen.has(groupId)) {
        seen.add(groupId)
        groupId = byId.get(groupId)?.groupId || ''
      }
      if (groupId !== c.groupId) item = { ...item, groupId }
      if (c.parentId && removed.has(c.parentId)) item = { ...item, parentId: undefined }
      if (Array.isArray(c.meta?.events))
        item = {
          ...item,
          meta: {
            ...c.meta,
            events: c.meta.events.map((e) =>
              Array.isArray(e?.cardIds)
                ? { ...e, cardIds: e.cardIds.filter((id: string) => !removed.has(id)) }
                : e,
            ),
          },
        }
      return item
    })
  return { ...b, cards, edges: b.edges.filter((e) => !removed.has(e.from) && !removed.has(e.to)) }
}
export function inside(c: Card, g: Card) {
  const x = c.x + c.w / 2,
    y = c.y + c.h / 2
  return x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h
}
export function dropTarget(cards: Card[], c: Card, excluded: Set<string>) {
  const candidates = cards.filter(
    (g) =>
      isFrame(g) && !g.locked && !g.meta?.folded && !excluded.has(g.id) && g.id !== c.id && inside(c, g),
  )
  return candidates.sort((a, b) => a.w * a.h - b.w * b.h)[0]?.id || ''
}
type Patches = Map<string, Partial<Card>>

// A dragged card uses its centre. A frame moved over a stationary card only needs
// to touch its bounds, including contact along an edge, in canvas coordinates.
export function captureTargets(cards: Card[], frame: Card) {
  if (!isFrame(frame) || frame.locked || frame.meta?.folded) return []
  return cards.filter(
    (c) =>
      !c.groupId &&
      !c.locked &&
      !isFrame(c) &&
      c.x <= frame.x + frame.w &&
      c.x + c.w >= frame.x &&
      c.y <= frame.y + frame.h &&
      c.y + c.h >= frame.y,
  )
}

// Use the same proposed rectangles for live highlights and the final transaction.
// Test exactly once, before fitting. A newly padded frame must not collect neighbours.
export function captureAssignments(scope: Card[], patches: Patches) {
  const targets = new Map<string, string>()
  if (!patches.size) return targets
  const frames: Card[] = []
  for (const c of scope) {
    const patch = patches.get(c.id)
    if (!patch || !isFrame(c) || (c.groupId && patches.has(c.groupId))) continue
    const next = { ...c, ...patch }
    if (next.x !== c.x || next.y !== c.y || next.w !== c.w || next.h !== c.h) frames.push(next)
  }
  // On multi-select, prefer the smallest touching frame. Selection peers remain independent.
  frames.sort((a, b) => a.w * a.h - b.w * b.h)
  for (const frame of frames)
    for (const target of captureTargets(scope, frame))
      if (!patches.has(target.id) && !targets.has(target.id)) targets.set(target.id, frame.id)
  return targets
}

// A workflow can display a frame without all its members. Preserve the offsets of
// omitted members, recursively, without applying a second delta to visible cards.
function includeHiddenMembers(cards: Card[], patches: Patches) {
  const shifts = new Map<string, { x: number; y: number }>()
  for (const c of cards) {
    const patch = patches.get(c.id)
    if (!patch || !isFrame(c) || c.locked) continue
    shifts.set(c.id, { x: (patch.x ?? c.x) - c.x, y: (patch.y ?? c.y) - c.y })
  }
  if (!shifts.size) return patches
  const children = new Map<string, Card[]>()
  for (const c of cards) {
    if (!c.groupId || c.locked || patches.has(c.id)) continue
    const group = children.get(c.groupId) || []
    group.push(c)
    children.set(c.groupId, group)
  }
  const full = new Map(patches)
  for (const [id, shift] of shifts) {
    for (const c of children.get(id) || []) {
      full.set(c.id, { x: c.x + shift.x, y: c.y + shift.y })
      if (isFrame(c)) shifts.set(c.id, shift)
    }
  }
  return full
}

// One undo entry includes geometry, membership, edge control points and the resized frames.
export function canvasPatch(b: Board, changes: Patches, resize = false, scope: Card[] = b.cards) {
  const byId = new Map(b.cards.map((c) => [c.id, c]))
  const editable = new Map([...changes].filter(([id]) => byId.has(id) && !byId.get(id)?.locked))
  if (!editable.size) return b
  const patches = resize ? editable : includeHiddenMembers(b.cards, editable)
  const moved = new Set(patches.keys())
  let cards = b.cards.map((c) => (patches.has(c.id) ? { ...c, ...patches.get(c.id) } : c))
  const coupled = captureAssignments(scope, editable)
  if (!resize) {
    const excluded = members(b.cards, [...moved])
    const visible = canvasLayout(scope, []).cards.filter(isFrame)
    for (const c of cards) {
      if (!moved.has(c.id) || (c.groupId && (moved.has(c.groupId) || byId.get(c.groupId)?.locked))) continue
      if (isFrame(c)) {
        // Passing over another frame should not nest two independent groups. Existing
        // nested groups can still be dragged out, or nested explicitly in the inspector.
        const parent = c.groupId && byId.get(c.groupId)
        if (parent && !inside(c, parent)) coupled.set(c.id, '')
        continue
      }
      const target = dropTarget(visible, c, excluded)
      if ((c.groupId || '') !== target) coupled.set(c.id, target)
    }
  }
  if (coupled.size) cards = cards.map((c) => (coupled.has(c.id) ? { ...c, groupId: coupled.get(c.id) } : c))
  if (resize) for (const id of moved) if (isFrame(byId.get(id)!)) cards = fitFrame(cards, id)
  cards = fitAncestors(cards, [...moved, ...coupled.keys()])
  const edges = b.edges.map((e) => {
    if (!e.c1 && !e.c2) return e
    const shift = (pt: Edge['c1'], id: string) => {
      const orig = byId.get(id),
        next = patches.get(id)
      return !pt || !orig || !next
        ? pt
        : { x: pt.x + (next.x ?? orig.x) - orig.x, y: pt.y + (next.y ?? orig.y) - orig.y }
    }
    return { ...e, c1: shift(e.c1, e.from), c2: shift(e.c2, e.to) }
  })
  return { ...b, cards, edges }
}
export function canvasLayout(cards: Card[], edges: Edge[]) {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const children = new Map<string, Card[]>()
  for (const c of cards)
    if (c.groupId) {
      const ls = children.get(c.groupId) || []
      ls.push(c)
      children.set(c.groupId, ls)
    }
  const visible: Card[] = [],
    frames: Card[] = [],
    depth = new Map<string, number>(),
    redirect = new Map<string, string>()
  for (const c of cards) {
    let id = c.groupId,
      parent = '',
      d = 0
    const seen = new Set<string>()
    while (id && !seen.has(id)) {
      seen.add(id)
      const g = byId.get(id)
      if (!g) break
      if (g.meta?.folded) parent = id
      id = g.groupId
      d++
    }
    if (parent) {
      redirect.set(c.id, parent)
      continue
    }
    if (isFrame(c)) {
      depth.set(c.id, d)
      frames.push(c.meta?.folded ? { ...c, w: Math.min(c.w, 286), h: 70 } : c)
    } else visible.push(c)
  }
  frames.sort((a, b) => depth.get(a.id)! - depth.get(b.id)!)
  const lines = edges.flatMap((e) => {
    const from = redirect.get(e.from) || e.from,
      to = redirect.get(e.to) || e.to
    if (from === to) return []
    return [from === e.from && to === e.to ? e : { ...e, from, to, c1: undefined, c2: undefined }]
  })
  return { cards: [...frames, ...visible], edges: lines, children }
}
