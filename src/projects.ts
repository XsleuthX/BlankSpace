import { createStore, get, set, setMany, delMany, keys, getMany } from 'idb-keyval'
import { uid, web, type Board, type Card, type Output } from './model'
import { exportFirstCut } from './firstcut'
import { exportTranscriber } from './transcriber'
import { frames } from './sample'
export { parse, combine, type Parsed } from './schema'
let db: ReturnType<typeof createStore>
const store = () => (db ??= createStore('blankspace-v2', 'studio'))
const volatile = new Map<string, Blob>()
const memoryBoards = new Map<string, Board>()
export const readBoard = async (id: string) => memoryBoards.get(id) || get<Board>('board/' + id, store())
export async function listBoards() {
  type Info = Pick<Board, 'id' | 'title' | 'updated'> & { count: number }
  const info = new Map<string, Info>()
  try {
    const ids = (await keys<string>(store())).filter((key) => key.startsWith('info/'))
    const list = await getMany<Info>(ids, store())
    for (const data of list) if (data) info.set(data.id, data)
  } catch {
    /* Boards opened during a storage failure remain accessible for export. */
  }
  for (const { id, title, updated, cards } of memoryBoards.values())
    info.set(id, { id, title, updated, count: cards.length })
  return [...info.values()].sort((a, b) => b.updated - a.updated)
}
export async function writeBoard(b: Board) {
  const { title, id, updated } = b
  if (temporary(b.cards)) {
    memoryBoards.set(id, b)
    return
  }
  try {
    await setMany(
      [
        ['info/' + id, { title, id, updated, count: b.cards.length }],
        ['board/' + id, b],
        ['active', id],
      ],
      store(),
    )
    memoryBoards.delete(id)
  } catch (e) {
    memoryBoards.set(id, b)
    throw e
  }
}
export async function lastBoard() {
  const id = await get<string>('active', store())
  return id ? readBoard(id) : undefined
}
export async function removeBoard(id: string) {
  try {
    await delMany(['board/' + id, 'info/' + id], store())
  } catch (e) {
    if (!memoryBoards.has(id)) throw e
  }
  memoryBoards.delete(id)
}
export const toURI = (file: Blob) =>
  new Promise<string>((res, rej) => {
    const reader = new FileReader()
    reader.onload = () => res(String(reader.result))
    reader.onerror = () => rej(new Error('Unable to read media'))
    reader.readAsDataURL(file)
  })
export const getBlob = async (id: string) =>
  volatile.get(id) || (await get<Blob>('file/' + id, store()).catch(() => undefined))
export async function stash(file: Blob) {
  const id = uid()
  try {
    await set('file/' + id, file, store())
  } catch {
    volatile.set(id, file)
  }
  return id
}
export const temporary = (cards: Card[]) => cards.some((c) => c.assetId && volatile.has(c.assetId))
export async function importAssets(cards: Card[]) {
  const assigned = new Map<string, string>(),
    result: Card[] = []
  for (const c of cards) {
    if (!c.media) {
      result.push(c)
      continue
    }
    if (
      !/^data:(image\/(?:png|jpeg|jpg|gif|webp|avif|bmp|svg\+xml)|(?:audio|video)\/[a-z0-9.+-]+|application\/pdf)(;[^,]+)*,/i.test(
        c.media,
      )
    ) {
      result.push({ ...c, media: undefined, url: web(c.url || c.media) })
      continue
    }
    const assetId = assigned.get(c.media) || (await stash(await (await fetch(c.media)).blob()))
    assigned.set(c.media, assetId)
    result.push({ ...c, media: undefined, assetId })
  }
  return result
}
export async function portable(cards: Card[]) {
  const out: Card[] = [],
    cache = new Map<string, string>()
  for (const c of cards) {
    let media = c.media
    if (c.assetId) {
      const id = c.assetId
      media = frames[id] || cache.get(id)
      if (!media) {
        const b = await getBlob(id)
        if (!b) throw Error('Missing file for ' + c.title + '. Relink the media before exporting.')
        media = await toURI(b)
        cache.set(id, media)
      }
      if (!media.startsWith('data:')) media = await toURI(await (await fetch(media)).blob())
    }
    out.push({ ...c, media, assetId: undefined })
  }
  return out
}
export function download(name: string, body: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([body], { type: mime })),
    el = document.createElement('a')
  el.href = url
  el.download = name.replace(/[<>:"/\\|?*]/g, '-')
  el.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function csvrow(...fields: unknown[]) {
  return fields
    .map((v) => {
      const s = String(v ?? '')
      return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
    })
    .join(',')
}
export async function send(b: Board, which: Output | 'project', items: Card[]) {
  const name = b.title.trim() || 'BlankSpace'
  if (which !== 'project' && !items.length) throw Error('Choose at least one card.')
  if (which === 'csv') {
    const titles = new Map(b.cards.map((c) => [c.id, c.title]))
    return download(
      name + '.csv',
      '\ufeff' +
        [
          csvrow(
            'ID',
            'Parent',
            'Kind',
            'Title',
            'Content',
            'Translation',
            'Speaker',
            'In (seconds)',
            'Out (seconds)',
            'URL',
            'Tags',
            'Done',
          ),
          ...items.map((c) =>
            csvrow(
              c.id,
              titles.get(c.parentId || ''),
              c.kind,
              c.title,
              c.body,
              c.translation,
              c.speaker,
              c.start,
              c.end,
              c.url,
              c.tags?.join(', '),
              c.done,
            ),
          ),
        ].join('\r\n'),
      'text/csv;charset=utf-8',
    )
  }
  const data =
    which === 'firstcut'
      ? exportFirstCut(
          await portable(
            items.map((c) =>
              c.mediaType && c.mediaType !== 'image' ? { ...c, assetId: undefined, media: undefined } : c,
            ),
          ),
          name,
        )
      : which === 'transcriber'
        ? exportTranscriber(items, name)
        : { ...b, cards: await portable(b.cards) }
  download(
    name + '.' + (which === 'project' ? 'blankspace' : which) + '.json',
    JSON.stringify(data, null, 2),
  )
}
