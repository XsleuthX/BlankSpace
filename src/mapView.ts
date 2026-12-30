import { readRoute, offset } from './wires'
import { type Card, type Edge, titleOf, tree, bounds } from './model'
import { isFrame } from './groups'
import { minimumSize, resizePatch } from './resize'
import { hasAsset } from './assets'

export const mapModes = {
  linked: 'Linked cards',
  all: 'All cards',
  assets: 'All assets',
  image: 'Images',
  video: 'Videos',
  pdf: 'PDFs',
  audio: 'Audio',
} as const
export type MapMode = keyof typeof mapModes
export type MapChoice = { mode: MapMode; context: boolean }
export function mapChoice(raw: string | null): MapChoice {
  try {
    const pref = JSON.parse(raw || '{}')
    return {
      mode: Object.hasOwn(mapModes, pref?.mode) ? pref.mode : 'linked',
      context: pref?.context !== false,
    }
  } catch {
    return { mode: 'linked', context: true }
  }
}

export type ViewEdge = Edge & { guide?: 'Group' | 'Source' | 'Parent' }
type Cluster = { cards: Card[]; w: number; h: number }
export function arrangeMap(cards: Card[], edges: Edge[], choice: MapChoice, focusId = '') {
  const index = new Map(cards.map((c) => [c.id, c]))
  const links: ViewEdge[] = edges
    .filter((e) => e.from !== e.to && index.has(e.from) && index.has(e.to))
    .map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
      label: e.label,
      ...(e.mapRoute ? { mapRoute: e.mapRoute } : {}),
    }))
  const pairs = new Set(links.map((e) => JSON.stringify([e.from, e.to])))
  const relatives = new Map<string, Set<string>>()
  const structure = new Map<string, string>()
  function guide(c: Card, from: unknown, kind: ViewEdge['guide']) {
    if (typeof from !== 'string' || !index.has(from) || c.id === from) return
    if (!structure.has(c.id)) structure.set(c.id, from)
    const pair = JSON.stringify([from, c.id])
    if (pairs.has(pair) || pairs.has(JSON.stringify([c.id, from]))) return
    pairs.add(pair)
    links.push({
      id: 'map-' + kind + '-' + c.id,
      from,
      to: c.id,
      guide: kind,
      mapRoute: readRoute(c.meta?.['guide' + kind]),
    })
  }
  for (const c of cards) {
    guide(c, c.parentId, 'Parent')
    const group = c.groupId && index.get(c.groupId)
    if (group && isFrame(group)) guide(c, c.groupId, 'Group')
    guide(c, c.meta?.sourceId, 'Source')
  }
  for (const e of links)
    for (const [a, b] of [
      [e.from, e.to],
      [e.to, e.from],
    ]) {
      const adj = relatives.get(a) || new Set<string>()
      adj.add(b)
      relatives.set(a, adj)
    }
  const { mode, context } = choice
  const matches = new Set(
    cards
      .filter((c) =>
        focusId
          ? c.id === focusId
          : mode === 'all'
            ? true
            : mode === 'linked'
              ? relatives.size === 0 || relatives.has(c.id)
              : hasAsset(c) && (mode === 'assets' || c.mediaType === mode),
      )
      .map((c) => c.id),
  )
  const include = new Set(matches)
  if (focusId || (mode !== 'all' && mode !== 'linked' && context)) {
    for (const id of matches) for (const n of relatives.get(id) || []) include.add(n)
  }
  const projected = cards.filter((c) => include.has(c.id))
  const filtered = links.filter((e) => include.has(e.from) && include.has(e.to))
  // A file search and a one-hop focus must reveal every match, even under a folded branch.
  const expandable = !focusId && (mode === 'linked' || mode === 'all')
  const cardList = projected.map((c) => ({
    ...c,
    parentId: structure.get(c.id),
    collapsed: expandable && c.collapsed,
  }))
  const { cards: computed, children } = tree(cardList, filtered)
  const coords = new Map(computed.map((n) => [n.id, n]))
  const visible = filtered.filter((e) => coords.has(e.from) && coords.has(e.to))
  const prior = new Set<string>()
  for (const [p, kids] of children) if (coords.has(p)) for (const c of kids) prior.add(c.id)
  const done = new Set<string>()
  const pieces: Cluster[] = []
  // Keep connected components together, with parents centred on their descendants.
  // Unrelated roots wrap into a new row instead of forming a single very tall column.
  for (const c of [...projected.filter((n) => !prior.has(n.id)), ...computed]) {
    if (!coords.has(c.id) || done.has(c.id)) continue
    const ids = new Set([c.id])
    for (const id of ids) for (const other of relatives.get(id) || []) if (coords.has(other)) ids.add(other)
    const block: Card[] = [],
      levels: number[] = [],
      widths: number[] = []
    let top = 0
    const visit = (id: string, depth: number): number | undefined => {
      if (done.has(id) || depth > 120) return
      const n = coords.get(id)
      if (!n) return
      done.add(id)
      const source = index.get(id)!
      const size = source.meta?.mapSize as Partial<Pick<Card, 'w' | 'h'>> | undefined
      const base = { ...source, w: 286, h: hasAsset(source) ? 112 : 104, locked: false }
      const dimensions = resizePatch(
        base,
        { w: size?.w ?? base.w, h: size?.h ?? base.h },
        minimumSize(base, true),
        true,
      )
      const node = {
        ...n,
        ...dimensions,
        w: dimensions.w ?? base.w,
        h: dimensions.h ?? base.h,
        parentId: source.parentId,
      }
      const start = top
      const childY: number[] = []
      for (const child of children.get(id) || []) {
        const y = visit(child.id, depth + 1)
        if (y != null) childY.push(y)
      }
      const centre = childY.length ? (childY[0] + childY[childY.length - 1]) / 2 : start + node.h / 2
      node.y = Math.max(start, centre - node.h / 2)
      top = Math.max(top, node.y + node.h + 30)
      levels.push(depth)
      widths[depth] = Math.max(widths[depth] || 0, node.w)
      block.push(node)
      return node.y + node.h / 2
    }
    for (const id of ids) if (!prior.has(id)) visit(id, 0)
    for (const id of ids) visit(id, 0)
    const x = [0]
    for (let i = 0; i < widths.length; i++) x.push(x[i] + widths[i] + 118)
    block.forEach((n, i) => (n.x = x[levels[i]]))
    const { w, h } = bounds(block)
    pieces.push({ cards: block, w, h })
  }
  const result: Card[] = []
  const widest = pieces.reduce((m, c) => Math.max(m, c.w), 0)
  const width = Math.max(
    700,
    Math.sqrt(pieces.reduce((sum, c) => sum + (c.w + 64) * (c.h + 56), 0) * 2.05),
    pieces.length > 2 && widest <= 710 ? widest * 2 + 72 : widest,
  )
  const columns: { x: number; w: number; h: number }[] = []
  let right = 0
  for (const piece of pieces.sort((a, b) => b.w - a.w || b.h - a.h)) {
    let col = columns.reduce<(typeof columns)[number] | undefined>(
      (short, c) => (c.w >= piece.w && (!short || c.h < short.h) ? c : short),
      undefined,
    )
    if (!col || right + piece.w <= width) {
      col = { x: right, w: piece.w, h: 0 }
      columns.push(col)
      right += piece.w + 72
    }
    for (const c of piece.cards) {
      c.x += col.x + offset(c).x
      c.y += col.h + offset(c).y
      result.push(c)
    }
    col.h += piece.h + 52
  }
  return {
    cards: result,
    edges: visible,
    children,
    matches,
    expandable,
    total: cards.length,
    hasLinks: relatives.size > 0,
    focusTitle: focusId && index.get(focusId) ? titleOf(index.get(focusId)!) : '',
  }
}
