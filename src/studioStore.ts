import {
  currentProject,
  indexRuns,
  reconcile,
  type Library,
  type BoardInfo,
  type ChangeSet,
} from './workspace'
import { promisifyRequest, createStore, get, set, keys, getMany } from 'idb-keyval'
import { uid, type View, type Board, type Card } from './model'
import type { Exchange } from './conversation'
let db: ReturnType<typeof createStore>
const store = () => (db ??= createStore('blankspace-v2', 'studio'))
const volatile = new Map<string, Blob>()
const memoryBoards = new Map<string, Board>()
export const readBoard = async (id: string) => memoryBoards.get(id) || get<Board>('board/' + id, store())
const catalogKey = 'library/2.2'
let sessionOnly = false
export const transientStorage = () => sessionOnly
export async function loadLibrary() {
  const [saved, last] = await getMany<Library | string>([catalogKey, 'active'], store())
  const ids = (await keys<string>(store())).filter((id) => id.startsWith('info/'))
  const records = (await getMany<BoardInfo>(ids, store())).filter((row): row is BoardInfo => !!row)
  const lib = reconcile(saved as Library | undefined, records, last as string | undefined)
  for (const p of lib.projects)
    if (p.pages.some((t) => !t.run && /^Story map|^故事地图/i.test(t.name))) {
      indexRuns(
        p,
        await getMany<Board>(
          p.pages.filter((t) => !t.run).map((t) => 'board/' + t.id),
          store(),
        ),
      )
    }
  return lib
}
export function useTemporaryStorage() {
  sessionOnly = true
}
// Conversations are project-local and intentionally separate from all portable data.
const temporaryChats = new Map<string, Exchange[]>()
export const readConversation = async (id: string): Promise<Exchange[]> =>
  sessionOnly ? (temporaryChats.get(id) ?? []) : ((await get<Exchange[]>('chat/' + id, store())) ?? [])
export async function saveConversation(id: string, turns: Exchange[], previous: Exchange[]) {
  if (sessionOnly) {
    if (turns.length) temporaryChats.set(id, turns)
    else temporaryChats.delete(id)
    return
  }
  await store()('readwrite', async (db) => {
    const tx = db.transaction,
      done = promisifyRequest(tx),
      catalog = db.get(catalogKey),
      saved = db.get('chat/' + id)
    let conflict = false
    saved.onsuccess = () => {
      if (
        !catalog.result?.projects.some((p: Library['projects'][number]) => p.id === id) ||
        JSON.stringify(saved.result ?? []) !== JSON.stringify(previous)
      ) {
        conflict = true
        tx.abort()
        return
      }
      if (turns.length) db.put(turns, 'chat/' + id)
      else db.delete('chat/' + id)
    }
    try {
      await done
    } catch (e) {
      if (conflict) throw Error('This project or conversation changed elsewhere. Reopen it to refresh.')
      throw e
    }
  })
}
// Commit a structural edit, its page bodies, index rows and removed records together.
// A stale tab must never replace a newer catalog or resurrect a removed page.
export async function writeChanges(change: ChangeSet, onlyView?: View) {
  const { library, writes, removed } = change
  const expected = library.revision - (onlyView ? 0 : 1)
  const transient = writes.filter((b) => temporary(b.cards))
  if (sessionOnly) {
    if (change.chat) temporaryChats.set(change.chat.id, change.chat.turns)
    for (const id of temporaryChats.keys())
      if (!library.projects.some((p) => p.id === id)) temporaryChats.delete(id)
    for (const b of writes) memoryBoards.set(b.id, b)
    for (const id of removed) memoryBoards.delete(id)
    return
  }
  const active = currentProject(library).activePage
  const views = onlyView
    ? null
    : new Map(
        library.projects.flatMap((p) =>
          [...p.pages, ...(p.trash || [])].map((page) => [page.id, page.view] as const),
        ),
      )
  await store()('readwrite', async (db) => {
    const tx = db.transaction
    const done = promisifyRequest(tx)
    const read = db.get(catalogKey)
    let conflict = false,
      failure: unknown
    read.onsuccess = () => {
      try {
        if ((read.result?.revision ?? 0) !== expected) {
          conflict = true
          tx.abort()
          return
        }
        if (!onlyView) {
          db.put(library, catalogKey)
          if (change.chat) db.put(change.chat.turns, 'chat/' + change.chat.id)
          const ids = new Set(library.projects.map((p) => p.id))
          for (const old of read.result?.projects ?? [])
            if (!ids.has(old.id)) db.delete('chat/' + old.id)
        }
        for (const b of writes) {
          const { id, title, updated, cards } = b
          // An unsaved file must not replace a good copy with a broken reference.
          if (transient.includes(b)) {
            if (onlyView) continue
            if (!memoryBoards.has(id))
              throw Error('Some media is in memory only. Export a backup before copying this page.')
            continue
          }
          db.put(
            { id, title, updated, view: onlyView || views?.get(id), count: cards.length },
            'info/' + id,
          )
          db.put(b, 'board/' + id)
        }
        for (const id of removed) {
          db.delete('board/' + id)
          db.delete('info/' + id)
        }
        if (!transient.some((b) => b.id === active)) db.put(active, 'active')
      } catch (e) {
        failure = e
        tx.abort()
      }
    }
    try {
      await done
    } catch (e) {
      if (conflict) throw Error('Another tab changed this library. Export your edits, then reload.')
      throw failure || e
    }
  })
  for (const b of writes)
    if (transient.includes(b)) memoryBoards.set(b.id, b)
    else memoryBoards.delete(b.id)
  for (const id of removed) memoryBoards.delete(id)
}
export async function writeBoard(b: Board, library: Library, view: View) {
  try {
    await writeChanges({ library, writes: [b], removed: [], copies: new Map() }, view)
  } catch (e) {
    memoryBoards.set(b.id, b)
    throw e
  }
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
