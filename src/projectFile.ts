import { fresh, type Board, type Card, type View } from './model'
import { parse, combine } from './schema'
import { collectionKey, preferences } from './collectionState'
import { mapChoice } from './mapView'
import { validView, type Project, type PageSeed } from './workspace'

const format = 'blankspace-project'
const mapKey = (id: string) => 'bs-map-212/' + id
export function pageSettings(id: string) {
  const read = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null')
    } catch {
      return null
    }
  }
  return {
    table: read(collectionKey(id, 'table')),
    mood: read(collectionKey(id, 'mood')),
    map: read(mapKey(id)),
  }
}
function cleanSettings(value: unknown, cards: Card[]) {
  const obj = value as Partial<ReturnType<typeof pageSettings>> | null
  const validIds = new Set(cards.map((c) => c.id))
  const clean = (which: 'table' | 'mood') => {
    const data = preferences(which, obj?.[which])
    // Do not include search terms or stale card identifiers in a shared file.
    return {
      ...data,
      query: '',
      page: 0,
      manual: data.manual.filter((i) => validIds.has(i)),
      hidden: data.hidden.filter((i) => validIds.has(i)),
    }
  }
  return { map: mapChoice(JSON.stringify(obj?.map ?? null)), table: clean('table'), mood: clean('mood') }
}
export type Settings = ReturnType<typeof cleanSettings>
export function applySettings(id: string, value?: ReturnType<typeof pageSettings>) {
  try {
    for (const [key, data] of [
      [mapKey(id), value?.map],
      [collectionKey(id, 'table'), value?.table],
      [collectionKey(id, 'mood'), value?.mood],
    ] as const) {
      if (data) localStorage.setItem(key, JSON.stringify(data))
      else localStorage.removeItem(key)
    }
    return true
  } catch {
    return false
  }
}
export function cloneSettings(from: string, to: string, cards: Card[]) {
  return applySettings(to, cleanSettings(pageSettings(from), cards))
}
type Portable = (cards: Card[]) => Promise<Card[]>
export async function exportProject(
  project: Project,
  read: (id: string) => Promise<Board | undefined>,
  portable: Portable,
) {
  const boards = await Promise.all(project.pages.map((p) => read(p.id)))
  const flat = boards.flatMap((b, i) => {
    if (!b || b.id !== project.pages[i].id) throw Error('Cannot export a project with a missing page.')
    return b.cards
  })
  const encoded = await portable(flat)
  const files = new Map<string, number>()
  let at = 0
  const pages = project.pages.map((p, i) => {
    const b = boards[i]!
    const slice = encoded.slice(at, at + b.cards.length)
    at += b.cards.length
    const cards = slice.map((c) => {
      const { media, assetId, ...data } = c
      // Resolve links by position in the portable project, even after renames or repeated previews.
      if (data.meta?.destinationId) {
        const destinationIndex = project.pages.findIndex((page) => page.id === data.meta?.destinationId)
        data.meta = { ...data.meta, destinationIndex }
      }
      if (!media) return data
      if (!files.has(media)) files.set(media, files.size)
      return { ...data, file: files.get(media) }
    })
    return {
      version: 2,
      title: p.name,
      view: p.view,
      settings: cleanSettings(pageSettings(p.id), b.cards),
      cards,
      edges: b.edges,
      flow: b.flow,
    }
  })
  return {
    format,
    version: 1,
    title: project.name,
    active: project.pages.findIndex((p) => p.id === project.activePage),
    pages,
    files: [...files.keys()],
  }
}
export type Package = {
  title: string
  active: number
  pages: (PageSeed & { settings: Settings })[]
  warnings: string[]
}
export function parseProject(raw: any): Package | undefined {
  if (raw?.format !== format) return
  if (
    raw.version !== 1 ||
    !Array.isArray(raw.pages) ||
    !raw.pages.length ||
    !Array.isArray(raw.files) ||
    !Number.isInteger(raw.active) ||
    !raw.pages[raw.active]
  )
    throw Error('Invalid BlankSpace project or start page.')
  const warnings: string[] = []
  const pages = raw.pages.map((item: any) => {
    if (item?.version !== 2 || !Array.isArray(item.cards) || !Array.isArray(item.edges))
      throw Error('Invalid page in this project.')
    const cards = item.cards.map((c: any) => {
      if (c?.file === undefined) return c
      const file = raw.files[c.file]
      if (
        !Number.isInteger(c.file) ||
        c.file < 0 ||
        typeof file !== 'string' ||
        !file.startsWith('data:')
      )
        throw Error('A page references a missing attachment.')
      return { ...c, media: file }
    })
    const parsed = parse({ ...item, cards }, 'page.json')
    warnings.push(...parsed.warnings)
    const board = combine(fresh(), parsed, false)
    const view: View = validView(item.view)
    return { board, view, settings: cleanSettings(item.settings, board.cards) }
  })
  for (const { board } of pages) {
    for (const card of board.cards) {
      const to = card.meta?.destinationIndex
      if (Number.isInteger(to) && pages[to]) {
        const dest = pages[to].board
        card.meta = { ...card.meta, destinationId: dest.id, destination: dest.title }
      }
    }
  }
  return {
    pages,
    active: raw.active,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Imported project',
    warnings,
  }
}
export async function restoreFiles(bundle: Package, importAssets: Portable) {
  const all = await importAssets(bundle.pages.flatMap((p) => p.board.cards))
  let at = 0
  return bundle.pages.map(({ board, view, settings }) => {
    const cards = all.slice(at, at + board.cards.length)
    at += board.cards.length
    return { view, settings, board: { ...board, cards } }
  })
}
