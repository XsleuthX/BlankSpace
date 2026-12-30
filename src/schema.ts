import { importedLayout } from './storyboard'
import { readRoute } from './wires'
import { migrateGroups } from './groups'
import {
  card,
  fresh,
  grid,
  kinds,
  remap,
  bounds,
  web,
  type Board,
  type Card,
  type Edge,
  type Flow,
  type ImportResult,
} from './model'
import { isFirstCut, importFirstCut } from './firstcut'
import { isTranscriber, importTranscriber } from './transcriber'
import { importLegacy, isLegacy } from './legacy'
import { validPlan } from './workflow'
export type Parsed = ImportResult & { flow?: Flow }

const str = (v: any) => (typeof v === 'string' ? v : '')
function parseV2(r: any): Parsed {
  const ids = new Set<string>(),
    links = new Set<string>()
  const cards: Card[] = r.cards.map((n: any) => {
    if (
      !n ||
      !str(n.id) ||
      ids.has(n.id) ||
      !kinds.includes(n.kind) ||
      ![n.x, n.y, n.w, n.h].every(Number.isFinite) ||
      n.w <= 0 ||
      n.h <= 0
    )
      throw Error('Invalid or duplicate BlankSpace card.')
    ids.add(n.id)
    return card({
      id: n.id,
      kind: n.kind,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
      title: str(n.title),
      body: str(n.body),
      mediaType: ['image', 'pdf', 'video', 'audio'].includes(n.mediaType) ? n.mediaType : undefined,
      media: str(n.media) || undefined,
      url: web(n.url) || undefined,
      color: /^#[0-9a-f]{6}$/i.test(n.color) ? n.color : undefined,
      done: !!n.done,
      locked: !!n.locked,
      collapsed: !!n.collapsed,
      parentId: str(n.parentId) || undefined,
      groupId: typeof n.groupId === 'string' ? n.groupId : undefined,
      speaker: str(n.speaker) || undefined,
      translation: str(n.translation) || undefined,
      start: Number.isFinite(n.start) ? n.start : undefined,
      end: Number.isFinite(n.end) ? n.end : undefined,
      tags: Array.isArray(n.tags) ? n.tags.filter((a: any) => typeof a === 'string') : [],
      meta: n.meta && typeof n.meta === 'object' && !Array.isArray(n.meta) ? n.meta : {},
    })
  })
  const edges: Edge[] = r.edges.map((e: any) => {
    if (!e || !str(e.id) || links.has(e.id) || !ids.has(e.from) || !ids.has(e.to))
      throw Error('Invalid link in this project.')
    links.add(e.id)
    const pt = (p: any) => (Number.isFinite(p?.x) && Number.isFinite(p?.y) ? { x: p.x, y: p.y } : undefined)
    return {
      id: e.id,
      from: e.from,
      to: e.to,
      label: str(e.label),
      c1: pt(e.c1),
      c2: pt(e.c2),
      ...(readRoute(e.route) ? { route: readRoute(e.route) } : {}),
      ...(readRoute(e.mapRoute) ? { mapRoute: readRoute(e.mapRoute) } : {}),
    }
  })
  const f = r.flow
  const flow: Flow | undefined =
    f && validPlan(f.plan)
      ? {
          prompt: str(f.prompt),
          plan: f.analyze ? { ...f.plan, notes: [] } : f.plan,
          analyze: f.analyze === true,
          provider: str(f.provider),
          step: 0,
          log: [],
          ids: [],
          inputIds: Array.isArray(f.inputIds)
            ? f.inputIds.filter((v: any) => typeof v === 'string' && v.length)
            : [],
          input: ['transcriber', 'firstcut'].includes(f.input) ? f.input : undefined,
        }
      : undefined
  return {
    title: str(r.title) || 'Imported board',
    source: 'BlankSpace V2',
    cards: migrateGroups(cards),
    edges,
    flow,
    warnings: flow ? ['The imported workflow is ready for review. No steps ran automatically.'] : [],
  }
}
export function parse(raw: any, name: string): Parsed {
  if (raw?.version === 2 && Array.isArray(raw.cards) && Array.isArray(raw.edges)) return parseV2(raw)
  if (isFirstCut(raw) || isTranscriber(raw)) {
    const r = isFirstCut(raw) ? importFirstCut(raw, name) : importTranscriber(raw, name)
    if (!r.cards.length) throw Error('This project has no usable scenes or excerpts.')
    return {
      ...r,
      cards: isFirstCut(raw)
        ? importedLayout(r.cards)
        : grid(r.cards.map((c) => ({ ...c, w: 290, h: c.mediaType || c.translation ? 242 : 185 }))),
    }
  }
  if (isLegacy(raw)) {
    const res = importLegacy(raw, name)
    for (const c of res.cards) {
      if (c.kind === 'note' || c.kind === 'task') c.meta = { ...c.meta, legacyText: true }
    }
    return { ...res, cards: migrateGroups(res.cards) }
  }
  throw Error('Unrecognised project. Choose a BlankSpace, Transcriber or First Cut JSON export.')
}
export function combine(b: Board, r: Parsed, append: boolean) {
  if (!append) return { ...fresh(r.title), cards: r.cards, edges: r.edges, flow: r.flow }
  const a = bounds(b.cards),
    z = bounds(r.cards)
  const incoming = remap(r.cards, r.edges, b.cards.length ? a.x + a.w + 90 - z.x : 0, a.y - z.y)
  return { ...b, cards: b.cards.concat(incoming.cards), edges: b.edges.concat(incoming.edges) }
}
