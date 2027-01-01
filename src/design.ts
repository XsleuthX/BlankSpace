import { citationIndex } from './citations'
import { type Board, type Card, type Kind, kinds } from './model'
import { hex, colors } from './creative'
import { wirePath, type Side } from './wires'

export const catalogue: Record<Kind, string> = {
  group: 'Section container only',
  note: 'context or contingency',
  claim: 'checkable fact with refs',
  source: 'original publisher via refs',
  quote: 'verbatim with refs or clearly proposed host line',
  reference: 'creative inspiration or rights',
  task: 'actionable checklist, items[]',
  question: 'unresolved issue or interview prompt',
  timeline:
    'chronology, events[] with when, title, detail, target node id. Use HH:MM for clock or YYYY-MM-DD for history',
  scene: 'film beat, seconds, narration in body, shots[] of camera directions',
  shot: 'only nested in scene',
  story: 'script or argument',
  image: 'still reference',
  video: 'footage lead',
  audio: 'sound cue',
  pdf: 'specific report or production document',
  clip: 'timecoded extract, start and end in seconds, target video/audio id',
  data: 'table, rows of [label,number] excluding totals',
  chart: 'comparison, target data id, chartType Bar/Line/Pie/Ranking',
  palette: 'visual identity, colors[] hex',
}
export const modes = ['Quick', 'Creative', 'Director'] as const
export type Mode = (typeof modes)[number]
export const layouts = ['flow', 'grid', 'stack', 'gallery', 'free'] as const
export type Layout = (typeof layouts)[number]
export type Style = {
  layout: Layout
  colors: string[]
  sections: { layout: Layout; types: Kind[]; sizes: string[]; links: number[][] }[]
}
export type Direction = { mode: Mode; style: string; reference?: Style; visual: boolean }
export const defaultDesign = (): Direction => ({ mode: 'Creative', style: 'Automatic', visual: false })
export const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
export const obj = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {}
export const clean = (x: unknown, n = 120) =>
  typeof x === 'string'
    ? Array.from(x.replace(/(?:https?:\/\/|www\.)\S+|[\0-\x09\x0b-\x1f]/gi, ' ').trim())
        .slice(0, n)
        .join('')
    : ''
export const choice = (x: unknown): Layout => layouts.find((l) => l === x) || 'grid'
export const coord = (x: unknown) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(3, Math.round(x))) : 0
export const tint = (v: string, r = 0.88) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(v.slice(i, i + 2), 16) * (1 - r) + 255 * r)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export function styleOf(b: Board): Style {
  const groups = b.cards.filter((c) => c.kind === 'group')
  const infer = (a: Card[]): Layout => {
    const xs = new Set(a.map((c) => Math.round(c.x / 80))),
      ys = new Set(a.map((c) => Math.round(c.y / 80)))
    return ys.size === 1
      ? 'flow'
      : xs.size === 1
        ? 'stack'
        : a.filter((c) => c.kind === 'image').length > a.length / 2
          ? 'gallery'
          : 'grid'
  }
  const loose = b.cards.filter(
    (c) => c.kind !== 'group' && !c.parentId && !groups.some((g) => c.groupId === g.id),
  )
  return {
    layout: groups.length ? choice(groups[0].meta?.boardLayout || infer(groups)) : infer(loose),
    colors: [
      ...new Set(
        b.cards.flatMap((c) => (c.kind === 'palette' ? colors(c) : [c.meta?.accent || c.color])).filter(hex),
      ),
    ].slice(0, 8),
    sections: [...groups, ...(loose.length ? [undefined] : [])].slice(0, 12).map((g) => {
      const a = (g ? b.cards.filter((c) => !c.parentId && c.groupId === g.id) : loose).slice(0, 18)
      const ids = a.map((c) => c.id)
      return {
        layout: choice(g?.meta?.sectionLayout || infer(a)),
        types: a.map((c) => c.kind),
        sizes: a.map((c) => (c.w >= 500 ? 'hero' : c.w < 300 ? 'small' : 'normal')),
        links: b.edges
          .map((e) => [ids.indexOf(e.from), ids.indexOf(e.to)])
          .filter((pair) => pair.every((n) => n >= 0))
          .slice(0, 20),
      }
    }),
  }
}
export const libraryKey = 'blankspace.design.v4'
export function designs(): Record<string, Style> {
  try {
    return Object.fromEntries(
      Object.entries(obj(JSON.parse(localStorage.getItem(libraryKey) || '{}')))
        .filter(([k, v]) => k.length <= 60 && Array.isArray(obj(v).sections))
        .slice(-30),
    ) as Record<string, Style>
  } catch {
    return {}
  }
}
export function saveDesign(board: Board) {
  if (!board.cards.length) return alert('Add some cards before saving a design.')
  const name = prompt(
    'Name this local design. Only layout, colours, node types, sizes and connection patterns are reused.',
    board.title,
  )
    ?.trim()
    .slice(0, 60)
  if (!name) return
  const all = designs()
  if (Object.hasOwn(all, name) && !confirm('Replace this saved design?')) return
  if (!Object.hasOwn(all, name) && Object.keys(all).length >= 30)
    return alert('Remove a saved design first. You can keep 30 designs.')
  try {
    localStorage.setItem(libraryKey, JSON.stringify({ ...all, [name]: styleOf(board) }))
  } catch {
    alert('Local storage is full or unavailable.')
  }
}
export const overlap = (a: Card, b: Card, gap = 0) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
const right = (a: Card[]) => Math.max(0, ...a.map((c) => c.x + c.w))
const bottom = (a: Card[]) => Math.max(0, ...a.map((c) => c.y + c.h))
function pack(a: Card[], layout: Layout, gap: number, outer = false, ratio = 2.1) {
  const width = Math.max(...a.map((c) => c.w), 1)
  const span = outer
    ? Math.max(width, Math.min(4200, Math.sqrt(a.reduce((s, c) => s + (c.w + gap) * (c.h + gap), 0) * ratio)))
    : Math.max(width, layout === 'flow' ? 1800 : layout === 'gallery' ? 1250 : 940)
  const placed: Card[] = []
  for (const c of a) {
    if (layout === 'stack') {
      c.x = 0
      c.y = placed.length ? bottom(placed) + gap : 0
    } else if (layout === 'free') {
      c.x = coord(c.meta?.gx) * (outer ? 520 : 310)
      c.y = coord(c.meta?.gy) * (outer ? 360 : 220)
      let blockers
      while ((blockers = placed.filter((p) => overlap(p, c, gap))).length) c.y = bottom(blockers) + gap
    } else if (layout === 'gallery' || layout === 'grid') {
      const pos = [0, ...placed.map((p) => p.x + p.w + gap)]
        .filter((x) => x + c.w <= span)
        .map((x) => {
          const prev = placed.filter((p) => x < p.x + p.w + gap && x + c.w + gap > p.x)
          return { x, y: prev.length ? bottom(prev) + gap : 0 }
        })
        .sort((a, b) => a.y - b.y || a.x - b.x)[0]
      Object.assign(c, pos)
    } else {
      const prev = placed.at(-1)
      const next = prev ? prev.x + prev.w + gap : 0
      c.x = next + c.w <= span ? next : 0
      c.y = prev ? (c.x ? prev.y : bottom(placed) + gap) : 0
    }
    placed.push(c)
  }
}
export function arrange(b: Board, layout: Layout) {
  const groups = b.cards.filter((c) => c.kind === 'group')
  const { hidden } = citationIndex(b.cards, b.edges)
  const main = b.edges.filter((e) => !hidden.has(e.id))
  for (const g of groups) {
    const a = b.cards.filter((c) => c.groupId === g.id && !c.parentId)
    // Keep the story in reading order, with each narration next to its scene.
    const paired = a
      .filter((c) => c.kind === 'scene')
      .flatMap((c) => {
        const text = a.find(
          (v) => v.meta?.researchDraft && v.meta.researchChapter === c.meta?.researchChapter,
        )
        return text ? [c, text] : []
      })
    const ordered =
      paired.length >= 4 &&
      new Set(paired).size === paired.length &&
      !['free', 'stack'].includes(String(g.meta?.sectionLayout))
    const section = choice(g.meta?.sectionLayout)
    if (ordered) {
      // Pair lanes align by scene even when neighbouring scripts have different lengths.
      const rest = a.filter((c) => !paired.includes(c))
      const split = Math.max(...paired.filter((_, i) => i % 2 === 0).map((c) => c.w)) + 26
      let y = 0
      for (let i = 0; i < paired.length; i += 2) {
        const scene = paired[i],
          script = paired[i + 1]
        scene.x = 0
        script.x = split
        scene.y = script.y = y
        y += Math.max(scene.h, script.h) + 26
      }
      pack(rest, 'grid', 26)
      for (const c of rest) c.y += y
    } else pack(a, section, 26)
    g.w = Math.max(320, right(a) + 56)
    g.h = bottom(a) + 104
  }
  // Keep the opening group anchored. Try several row widths, trading
  // occupied area against screen fit and the distances between linked cards.
  const positions = new Map(b.cards.map((c) => [c.id, c]))
  let best = Infinity,
    selected = 2.1,
    order = groups
  const options = [groups]
  if (layout === 'grid' && groups.length <= 16) {
    for (let i = 1; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const next = [...groups]
        next[i] = groups[j]
        next[j] = groups[i]
        options.push(next)
      }
  }
  for (const candidate of options)
    for (const ratio of layout === 'grid' || layout === 'gallery' || layout === 'flow'
      ? [2.1, 1.2, 1.55, 1.85, 2.45, 2.9, 3.5]
      : [2.1]) {
      pack(candidate, layout, 44, true, ratio)
      const w = right(groups),
        h = bottom(groups)
      const lines: Segment[] = []
      let distance = 0,
        intersections = 0
      for (const e of main) {
        const a = positions.get(e.from),
          z = positions.get(e.to)
        const g = positions.get(a?.groupId || ''),
          k = positions.get(z?.groupId || '')
        if (a && z && g && k && g !== k) {
          if (main.length <= 72) {
            const path: Segment = [
              g.x + a.x + a.w / 2,
              g.y + a.y + a.h / 2,
              k.x + z.x + z.w / 2,
              k.y + z.y + z.h / 2,
            ]
            for (const other of lines) if (crosses(path, other)) intersections++
            lines.push(path)
          }
          distance += Math.hypot(
            g.x + a.x + a.w / 2 - k.x - z.x - z.w / 2,
            g.y + a.y + a.h / 2 - k.y - z.y - z.h / 2,
          )
        }
      }
      const score =
        Math.max(w / 1.65, h) +
        Math.sqrt(w * h) * 0.34 +
        (distance / Math.max(6, main.length)) * 1.35 +
        intersections * 110 +
        (candidate === groups ? 0 : 32)
      if (score < best) {
        best = score
        selected = ratio
        order = candidate
      }
    }
  pack(order, layout, 44, true, selected)
  for (const c of b.cards.filter((c) => c.groupId && !c.parentId)) {
    const g = groups.find((g) => g.id === c.groupId)!
    c.x += g.x + 28
    c.y += g.y + 76
  }
  for (const c of b.cards.filter((c) => c.parentId)) {
    const p = b.cards.find((a) => a.id === c.parentId)!
    c.x = p.x + 16 + ((Number(c.meta?.shotIndex) - 1) % 2) * 212
    c.y = p.y + 88
  }
  route({ ...b, edges: main })
}
type Segment = [number, number, number, number]
function crosses([x, y, u, v]: Segment, [a, b, c, d]: Segment) {
  if (
    Math.max(x, u) < Math.min(a, c) ||
    Math.max(a, c) < Math.min(x, u) ||
    Math.max(y, v) < Math.min(b, d) ||
    Math.max(b, d) < Math.min(y, v)
  )
    return false
  return (
    ((u - x) * (b - y) - (v - y) * (a - x)) * ((u - x) * (d - y) - (v - y) * (c - x)) < 0 &&
    ((c - a) * (y - b) - (d - b) * (x - a)) * ((c - a) * (v - b) - (d - b) * (u - a)) < 0
  )
}
export function route(b: Board) {
  const prior: Segment[] = []
  const left = Math.min(...b.cards.map((c) => c.x)),
    top = Math.min(...b.cards.map((c) => c.y)),
    maxX = right(b.cards),
    maxY = bottom(b.cards)

  const visible = b.cards.filter((c) => !c.parentId && c.kind !== 'group')
  const index = new Map(visible.map((c) => [c.id, c]))
  const distance = (e: Board['edges'][number]) => {
    const a = index.get(e.from),
      d = index.get(e.to)
    return a && d ? Math.hypot(a.x - d.x, a.y - d.y) : 0
  }
  for (const e of [...b.edges].sort((a, b) => distance(a) - distance(b))) {
    const a = visible.find((c) => c.id === e.from),
      d = visible.find((c) => c.id === e.to)
    if (!a || !d) continue
    e.route = undefined
    const obstacles = visible.filter((c) => c !== a && c !== d)
    const direct = wirePath(a, d, e, false)
    const horizontal = Math.abs(direct.ex - direct.sx) > Math.abs(direct.ey - direct.sy)
    const axis: Side[] = horizontal ? ['top', 'bottom'] : ['left', 'right']
    let best = Infinity,
      chosen: Segment[] = []
    const sx: Side = a.x + a.w / 2 < d.x + d.w / 2 ? 'right' : 'left',
      sy: Side = a.y + a.h / 2 < d.y + d.h / 2 ? 'bottom' : 'top'
    const ex: Side = sx === 'right' ? 'left' : 'right',
      ey: Side = sy === 'top' ? 'bottom' : 'top'
    const ends: [Side?, Side?][] = [[], [axis[0], axis[0]], [axis[1], axis[1]]]
    if (b.edges.length <= 120) ends.push([sx, ey], [sy, ex], [sx, ex], [sy, ey])
    for (const [side, end] of ends) {
      for (const n of !side ? [0] : side === end ? [30, 90, 180, 350, 600] : [0, 80, -80, 200, -200]) {
        const bend = horizontal ? { x: 0, y: side === 'top' ? -n : n } : { x: side === 'left' ? -n : n, y: 0 }
        const opt = { start: side, end, bend }
        const path = wirePath(a, d, e, false, opt)
        const coords = path.path.slice(2).replace('C', '').trim().split(/\s+/).map(Number)
        const segments: Segment[] = []
        let hits = 0,
          crossings = 0,
          outside = 0,
          length = 0,
          px = path.sx,
          py = path.sy
        for (let i = 1; i <= 24; i++) {
          const t = i / 24,
            u = 1 - t
          const pt = (j: number) =>
            u ** 3 * coords[j] +
            3 * u * u * t * coords[j + 2] +
            3 * u * t * t * coords[j + 4] +
            t ** 3 * coords[j + 6]
          const x = pt(0),
            y = pt(1)
          length += Math.hypot(x - px, y - py)
          if (i % 3 === 0) {
            const prev = segments.at(-1)
            const seg: Segment = [prev?.[2] ?? path.sx, prev?.[3] ?? path.sy, x, y]
            for (const line of prior) if (crosses(seg, line) && ++crossings >= 8) break
            segments.push(seg)
          }
          px = x
          py = y
          if (
            i < 24 &&
            [a, d].some((c) => x > c.x + 2 && x < c.x + c.w - 2 && y > c.y + 2 && y < c.y + c.h - 2)
          )
            hits += 4
          outside = Math.max(outside, left - x, x - maxX, top - y, y - maxY)
          if (
            i < 24 &&
            obstacles.some((c) => x > c.x - 6 && x < c.x + c.w + 6 && y > c.y - 6 && y < c.y + c.h + 6)
          )
            hits++
        }
        const score = hits * 310 + Math.abs(n) * 1.2 + length * 0.26 + crossings * 620 + outside * 3
        if (score < best) {
          best = score
          chosen = segments
          e.route = side ? opt : undefined
        }
        if (!hits && !crossings) break
      }
      if (best <= Math.hypot(direct.ex - direct.sx, direct.ey - direct.sy) * 0.19) break
    }
    prior.push(...chosen)
  }
}
export function overview(b: Board) {
  const cards = b.cards.filter((c) => !c.parentId)
  return {
    width: right(cards),
    height: bottom(cards),
    types: kinds.filter((k) => b.cards.some((c) => c.kind === k)),
    cards: cards.length,
    wires: b.edges.length,
  }
}
