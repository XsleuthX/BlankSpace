import { hasAsset } from './assets'
import { kinds, type Card, type Kind } from './model'

export type Collection = 'table' | 'mood'
export const orderLabels = {
  manual: 'Manual order',
  title: 'Title',
  kind: 'Type',
  group: 'Group',
  start: 'Timecode',
  speaker: 'Speaker',
  credit: 'Credit',
  rights: 'Usage rights',
}
export type Order = keyof typeof orderLabels
export const filterLabels = {
  all: 'All',
  visual: 'Visuals',
  assets: 'Assets',
  image: 'Images',
  video: 'Video',
  pdf: 'PDF',
  audio: 'Audio',
  palette: 'Palettes',
}
export type Category = keyof typeof filterLabels
export type Filter = Category | `kind:${Kind}`
export type Preferences = {
  filter: Filter
  order: Order
  query: string
  descending: boolean
  compact: boolean
  page: number
  manual: string[]
  hidden: string[]
}

export function collectionKey(boardId: string, view: Collection) {
  return 'bs-collection-v1:' + view + ':' + boardId
}

export function preferences(view: Collection, value?: unknown): Preferences {
  const saved = value && typeof value === 'object' ? (value as Partial<Preferences>) : {}
  const ids = (list: unknown) =>
    Array.isArray(list)
      ? [...new Set(list.filter((id): id is string => typeof id === 'string' && !!id))]
      : []
  const validFilter =
    typeof saved.filter === 'string' &&
    (Object.hasOwn(filterLabels, saved.filter) || kinds.some((k) => saved.filter === 'kind:' + k))
  const order =
    typeof saved.order === 'string' && Object.hasOwn(orderLabels, saved.order) ? saved.order : 'manual'
  return {
    filter: validFilter ? saved.filter! : view === 'mood' ? 'visual' : 'all',
    order,
    query: typeof saved.query === 'string' ? saved.query : '',
    descending: order !== 'manual' && saved.descending === true,
    compact: saved.compact === true,
    page:
      typeof saved.page === 'number' && Number.isSafeInteger(saved.page) && saved.page >= 0
        ? saved.page
        : 0,
    manual: ids(saved.manual),
    hidden: ids(saved.hidden),
  }
}

export function paletteColors(c: Card) {
  return c.meta?.palette ? c.body.match(/#[\da-f]{6}\b/gi) || [] : []
}

export function matchesFilter(c: Card, filter: Filter): boolean {
  if (filter === 'all') return true
  if (filter.startsWith('kind:')) return c.kind === filter.slice(5)
  if (filter === 'palette') return paletteColors(c).length > 0
  if (filter === 'visual') return c.kind==='chart'||(c.kind==='image'&&!c.mediaType)|| (hasAsset(c) && c.mediaType !== 'audio') || paletteColors(c).length > 0
  return hasAsset(c) && (filter === 'assets' || c.mediaType === filter)
}

// Keep live board ids in saved order. New cards go at the end and never rewrite canvas z-order.
export function orderedIds(all: Card[], manual: string[]) {
  const pending = new Set(all.map((c) => c.id))
  return manual.filter((id) => pending.delete(id)).concat([...pending])
}

// Only the slots belonging to the filtered, unlocked subset may change. This keeps hidden
// cards, workflow exclusions and members of locked groups in their original positions.
export function moveInCollection(
  ids: string[],
  movable: string[],
  source: string,
  target: string,
  after: boolean,
) {
  if (source === target || !movable.includes(source) || !movable.includes(target)) return ids
  const allowed = new Set(movable)
  const next = ids.filter((id) => allowed.has(id) && id !== source)
  const index = next.indexOf(target)
  if (index < 0 || !ids.includes(source)) return ids
  next.splice(index + Number(after), 0, source)
  let i = 0
  return ids.map((id) => (allowed.has(id) ? next[i++] : id))
}

// A newly uploaded batch can span several file types. Keep any filter that still shows
// the whole batch, otherwise reveal it under the narrowest standard tab for this view.
export function revealFilter(view: Collection, filter: Filter, added: Card[]): Filter {
  if (added.every((c) => matchesFilter(c, filter))) return filter
  if (view === 'mood' && added.every((c) => matchesFilter(c, 'visual'))) return 'visual'
  return added.every(hasAsset) ? 'assets' : 'all'
}
