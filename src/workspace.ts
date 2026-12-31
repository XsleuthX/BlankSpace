import { fresh, uid, type Board, type View } from './model'
import { migrateGroups } from './groups'

export type Folder = { id: string; name: string; folderId: string }
export type Page = {
  cleared?: string
  run?: string
  result?: string
  id: string
  name: string
  view: View
}
export type Project = Folder & {
  parentProject?: string
  series?: string
  trash?: Page[]
  template: boolean
  updated: number
  pages: Page[]
  activePage: string
}
export type Library = { projects: Project[]; folders: Folder[]; activeProject: string; revision: number }
export type LibraryAction =
  | { type: 'newProject' | 'newFolder'; name: string; folderId: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'move'; id: string; folderId: string }
  | { type: 'delete' | 'open'; id: string }
  | { type: 'duplicate' | 'saveTemplate' | 'useTemplate'; id: string; name: string; folderId: string }
  | { type: 'import' | 'export' | 'builtins' }
export type Batch = {
  type: 'batch'
  op: 'clear' | 'delete' | 'copy' | 'move' | 'restore' | 'purge'
  ids: string[]
  projectId?: string
  name?: string
}
export type PageAction =
  | Batch
  | { type: 'newPage'; name: string; view: View; seed?: Board }
  | { type: 'selectPage' | 'deletePage'; id: string }
  | { type: 'duplicatePage' | 'renamePage'; id: string; name: string }
  | { type: 'orderPage'; id: string; by: 1 | -1 }
  | { type: 'movePage'; id: string; projectId: string }
export type PageSeed = { board: Board; view: View }
export type WorkspaceAction =
  | Exclude<LibraryAction, { type: 'import' | 'export' | 'builtins' }>
  | PageAction
  | {
      type: 'researchPages'
      boards: Board[]
      useStarter?: boolean
      destination?: 'new' | 'append' | 'replace'
      name?: string
      result?: string
      parent?: string
      history?: import('./conversation').Exchange[]
    }
  | { type: 'importProject'; name: string; pages: PageSeed[]; active: number }
export type BoardInfo = { id: string; title: string; updated: number; view?: View; count: number }
export const emptyLibrary = (): Library => ({
  projects: [],
  folders: [],
  activeProject: '',
  revision: 0,
})
export function currentProject(lib: Library) {
  const p = lib.projects.find((p) => p.id === lib.activeProject && !p.template)
  if (!p) throw Error('No current project.')
  return p
}
export function currentPage(p: Project) {
  const page = p.pages.find((t) => t.id === p.activePage)
  if (!page) throw Error('This page is unavailable.')
  return page
}
export const validView = (v: unknown): View =>
  v === 'map' || v === 'table' || v === 'mood' || v === 'flow' ? v : 'canvas'
const nameOf = (n: string) => {
  const name = n.trim()
  if (!name) throw Error('Enter a name.')
  return name
}
// Old board ids remain page ids so media, links and browser preferences remain accessible.
export function reconcile(saved: Library | undefined, records: BoardInfo[], last?: string) {
  const lib = saved ? structuredClone(saved) : emptyLibrary()
  const infos = new Map(records.map((r) => [r.id, r]))
  for (const p of lib.projects)
    for (const page of [...p.pages, ...(p.trash || [])]) {
      const row = infos.get(page.id)
      if (row) {
        if (row.view) page.view = validView(row.view)
        p.updated = Math.max(p.updated, row.updated)
        infos.delete(page.id)
      }
    }
  for (const old of infos.values()) {
    const project = {
      id: uid(),
      name: old.title || 'Untitled project',
      updated: old.updated,
      template: false,
      folderId: '',
      pages: [{ id: old.id, name: 'Page 1', view: validView(old.view) }],
      activePage: old.id,
    }
    lib.projects.push(project)
    if (old.id === last || !lib.activeProject) lib.activeProject = project.id
  }
  return lib
}
// Rebuild a research set from the story-map links in portable and pre-3.5 boards.
// Never rely on page order, user-edited titles or matching topic text to merge results.
export function indexRuns(project: Project, boards: (Board | undefined)[]) {
  const pages = new Map(project.pages.filter((p) => !p.run).map((p) => [p.id, p]))
  const graph = new Map<string, Set<string>>()
  for (const b of boards)
    if (
      b &&
      pages.has(b.id) &&
      b.cards.some((c) => c.meta?.researchRoot || c.meta?.researchTopic !== undefined)
    )
      graph.set(b.id, new Set())
  for (const b of boards)
    if (b && graph.has(b.id))
      for (const c of b.cards) {
        const d = c.meta?.destinationId
        if (typeof d === 'string' && graph.has(d)) {
          graph.get(b.id)!.add(d)
          graph.get(d)!.add(b.id)
        }
      }
  for (const [id, edges] of graph) {
    if (!edges.size || pages.get(id)?.run) continue
    const run = uid(),
      queue = [id]
    while (queue.length) {
      const key = queue.pop()!,
        t = pages.get(key)!
      if (t.run) continue
      t.run = run
      queue.push(...graph.get(key)!)
    }
  }
}

export type ChangeSet = {
  chat?: { id: string; turns: import('./conversation').Exchange[] }
  library: Library
  writes: Board[]
  removed: string[]
  copies: Map<string, string>
}
export function remember(lib: Library, b: Board, view: View) {
  const p = currentProject(lib)
  if (p.activePage !== b.id) throw Error('Page changed. Reopen the project before continuing.')
  currentPage(p).view = view
  p.updated = Math.max(p.updated, b.updated)
}
export async function plan(
  lib: Library,
  a: WorkspaceAction,
  read: (id: string) => Promise<Board | undefined>,
): Promise<ChangeSet> {
  const l = structuredClone(lib)
  const result: ChangeSet = { library: l, writes: [], removed: [], copies: new Map() }
  const time = Date.now()
  const folder = (id: string) => {
    if (id && !l.folders.some((f) => f.id === id)) throw Error('Folder no longer exists.')
    return id
  }
  const readPage = async (id: string) => {
    const b = await read(id)
    if (!b || b.id !== id) throw Error('A page is missing. The project has not been changed.')
    return b
  }
  const copy = async (page: Page, name = page.name, review = false) => {
    const original = await readPage(page.id)
    const id = uid()
    // Card and edge ids are page-local. Retaining them preserves every internal reference and saved order.
    const b: Board = { ...structuredClone(original), id, title: name, updated: time }
    if (b.flow && review)
      b.flow = {
        ...b.flow,
        step: 0,
        log: [],
        ids: [],
        plan: b.flow.analyze ? { ...b.flow.plan, notes: [] } : b.flow.plan,
      }
    result.writes.push(b)
    result.copies.set(id, page.id)
    return { id, name, view: page.view }
  }
  const addProject = (name: string, folderId: string, pages: Page[], at = 0, template = false) => {
    if (!pages.length || !pages[at]) throw Error('The project needs a valid start page.')
    const project = {
      id: uid(),
      name: nameOf(name),
      template,
      folderId: folder(folderId),
      updated: time,
      pages,
      activePage: pages[at].id,
    }
    l.projects.unshift(project)
    if (!template) l.activeProject = project.id
  }
  const makePage = (b: Board, v: View) => {
    if (
      l.projects.some((p) => p.pages.some((t) => t.id === b.id)) ||
      result.writes.some((w) => w.id === b.id)
    )
      throw Error('Page identity already in use.')
    const page = { id: b.id, name: nameOf(b.title), view: validView(v) }
    result.writes.push({ ...b, cards: migrateGroups(b.cards), updated: time })
    return page
  }
  function archive(p: Project, pages: Page[]) {
    p.trash = [...(p.trash || []), ...pages]
    p.pages = p.pages.filter((t) => !pages.includes(t))
  }
  function ensure(p: Project) {
    if (!p.pages.length) p.pages = [makePage(fresh('Page 1'), 'canvas')]
    if (!p.pages.some((t) => t.id === p.activePage)) p.activePage = p.pages[0].id
    p.updated = time
  }
  if (a.type === 'batch') {
    const p = currentProject(l),
      trash = a.op === 'restore' || a.op === 'purge'
    const pages = (trash ? p.trash || [] : p.pages).filter((t) => a.ids.includes(t.id))
    if (!pages.length || pages.length !== a.ids.length)
      throw Error('Selection changed. Select the pages again.')
    const runs = new Set(pages.map((t) => t.run).filter(Boolean))
    if (['move', 'copy'].includes(a.op) && p.pages.some((t) => runs.has(t.run) && !pages.includes(t)))
      throw Error('Select the linked research pages too.')
    if (trash) {
      p.trash = p.trash!.filter((t) => !pages.includes(t))
      if (a.op === 'restore') {
        for (const t of pages) {
          const target = p.pages.find((pg) => pg.id === t.cleared)
          if (target && !result.writes.some((b) => b.id === target.id)) {
            const blank = await readPage(target.id)
            if (!blank.cards.length && !blank.edges.length && !blank.flow) {
              const saved = await readPage(t.id)
              result.writes.push({
                ...structuredClone(saved),
                id: target.id,
                title: target.name,
                updated: time,
              })
              result.copies.set(target.id, t.id)
              result.removed.push(t.id)
              continue
            }
          }
          delete t.cleared
          p.pages.push(t)
        }
      } else result.removed.push(...a.ids)
    } else if (a.op === 'copy') {
      const keys = new Map([...runs].map((k) => [k, uid()]))
      for (const t of pages) p.pages.push({ ...(await copy(t, t.name + ' copy')), run: keys.get(t.run) })
    } else if (a.op === 'move') {
      const dest = l.projects.find((x) => x.id === a.projectId && x.id !== p.id && !x.template)
      if (dest) {
        dest.pages.push(...pages)
        dest.updated = time
      } else if (!a.projectId && a.name) {
        addProject(a.name, p.folderId, pages)
      } else throw Error('Choose a destination.')
      p.pages = p.pages.filter((t) => !pages.includes(t))
    } else if (a.op === 'delete') archive(p, pages)
    else if (a.op === 'clear') {
      for (const t of pages) {
        const backup = {
          ...(await copy(t, t.name + ' · before clear')),
          cleared: t.id,
          run: t.run,
          result: t.result,
        }
        p.trash = [...(p.trash || []), backup]
        result.writes.push({ ...fresh(t.name), id: t.id })
      }
    }
    ensure(p)
  } else if (a.type === 'importProject') {
    // Reopening an example or a backup should leave the two projects easy to distinguish.
    const names = new Set(l.projects.filter((p) => !p.template).map((p) => p.name))
    const base = nameOf(a.name)
    let title = base,
      n = 2
    while (names.has(title)) title = base + ' (' + n++ + ')'
    addProject(
      title,
      '',
      a.pages.map((s) => makePage(s.board, s.view)),
      a.active,
    )
    indexRuns(currentProject(l), result.writes)
  } else if (a.type === 'newProject') {
    addProject(a.name, a.folderId, [makePage(fresh('Page 1'), 'canvas')])
  } else if (a.type === 'newFolder') {
    l.folders.push({ name: nameOf(a.name), id: uid(), folderId: folder(a.folderId) })
  } else if (a.type === 'researchPages') {
    const p = currentProject(l)
    if (!a.boards.length) throw Error('No research pages to add.')
    const run = uid()
    // The empty starter is the only page we may reuse. Preserve its identity for the view.
    const first = p.pages[0]
    const starter =
      a.useStarter &&
      a.destination !== 'new' &&
      a.destination !== 'replace' &&
      a.boards.length === 1 &&
      p.pages.length === 1 &&
      !first.run &&
      first.view === 'canvas' &&
      first.name === 'Page 1' &&
      !p.trash?.length
        ? await readPage(first.id)
        : undefined
    const reuse = starter && !starter.cards.length && !starter.edges.length && !starter.flow
    const pages = a.boards.map((b) => ({ ...makePage(b, 'canvas'), run, result: a.result }))
    if (reuse) {
      const next = pages[0]
      const write = result.writes.find((b) => b.id === next.id)!
      next.id = first.id
      write.id = first.id
      p.pages = pages
    } else if (a.destination === 'new') {
      const series = p.series && l.folders.some((f) => f.id === p.series) ? p.series : uid()
      if (series !== p.series) l.folders.push({ id: series, name: p.name, folderId: p.folderId })
      p.series = series
      p.folderId = series
      const base = nameOf(a.name || 'Research revision')
      let name = base,
        i = 2
      while (l.projects.some((x) => x.folderId === series && x.name === name))
        name = base + ' (' + i++ + ')'
      addProject(name, series, pages)
      const child = currentProject(l)
      child.series = series
      child.parentProject = p.id
      if (a.history?.length) result.chat = { id: child.id, turns: a.history }
    } else {
      if (a.destination === 'replace') {
        const prev = p.pages.filter((t) => a.parent && t.result === a.parent)
        if (!prev.length || new Set(prev.map((t) => t.run)).size !== 1)
          throw Error('Original result unavailable or duplicated. Choose a new project.')
        archive(p, prev)
      }
      p.pages.push(...pages)
      p.activePage = pages[0].id
    }
    p.updated = time
  } else if (a.type === 'newPage') {
    const p = currentProject(l)
    const page = makePage({ ...(a.seed || fresh()), title: nameOf(a.name) }, a.view)
    p.pages.push(page)
    p.activePage = page.id
    p.updated = time
  } else if ('id' in a) {
    const project = l.projects.find((i) => i.id === a.id)
    const item = project || l.folders.find((i) => i.id === a.id)
    if (item) {
      switch (a.type) {
        case 'rename':
          item.name = nameOf(a.name)
          if (project) project.updated = time
          break
        case 'move': {
          const parents = new Set([item.id])
          let id = folder(a.folderId)
          while (id) {
            if (parents.has(id)) throw Error('A folder cannot contain itself.')
            parents.add(id)
            id = l.folders.find((f) => f.id === id)?.folderId || ''
          }
          item.folderId = a.folderId
          break
        }
        case 'delete':
          if (item.id === l.activeProject) throw Error('Open another project before removing this one.')
          if ([...l.folders, ...l.projects].some((x) => x.folderId === item.id))
            throw Error('Move the contents out of this folder first.')
          if (project)
            result.removed.push(...[...project.pages, ...(project.trash || [])].map((t) => t.id))
          l.projects = l.projects.filter((i) => i.id !== item.id)
          l.folders = l.folders.filter((i) => i.id !== item.id)
          break
        case 'open':
          if (!project || project.template) throw Error('Create a project from the template to edit it.')
          l.activeProject = item.id
          break
        case 'saveTemplate':
        case 'useTemplate':
        case 'duplicate': {
          if (!project || (a.type === 'useTemplate' && !project.template))
            throw Error('Choose a valid source project.')
          const template = a.type === 'saveTemplate' || (a.type === 'duplicate' && project.template)
          const pages = await Promise.all(
            project.pages.map((page) => copy(page, page.name, template || project.template)),
          )
          addProject(
            a.name,
            a.folderId,
            pages,
            project.pages.findIndex((t) => t.id === project.activePage),
            template,
          )
          indexRuns(l.projects[0], result.writes)
          break
        }
        default:
          throw Error('Select a page.')
      }
    } else {
      const p = currentProject(l)
      const ix = p.pages.findIndex((t) => t.id === a.id)
      if (ix < 0) throw Error('This item no longer exists.')
      const page = p.pages[ix]
      if (a.type !== 'selectPage') p.updated = time
      switch (a.type) {
        case 'selectPage':
          p.activePage = page.id
          break
        case 'renamePage':
          page.name = nameOf(a.name)
          result.writes.push({ ...(await readPage(page.id)), title: page.name, updated: time })
          break
        case 'duplicatePage': {
          const cloned = await copy(page, nameOf(a.name))
          p.pages.splice(ix + 1, 0, cloned)
          p.activePage = cloned.id
          break
        }
        case 'orderPage': {
          if (!p.pages[ix + a.by]) throw Error('Page already at the boundary.')
          p.pages.splice(ix, 1)
          p.pages.splice(ix + a.by, 0, page)
          break
        }
        case 'deletePage':
        case 'movePage': {
          if (p.pages.length === 1) throw Error('Keep at least one page in each project.')
          if (a.type === 'movePage') {
            const dest = l.projects.find((i) => i.id === a.projectId && !i.template && i.id !== p.id)
            if (!dest) throw Error('Select another project.')
            dest.pages.push(page)
            dest.updated = time
          } else p.trash = [...(p.trash || []), page]
          p.pages.splice(ix, 1)
          if (p.activePage === a.id) p.activePage = p.pages[Math.min(ix, p.pages.length - 1)].id
          break
        }
        default:
          throw Error('Choose a valid project or folder.')
      }
    }
  }
  if (result.copies.size) {
    const replacements = new Map([...result.copies].map(([to, from]) => [from, to]))
    for (const b of result.writes)
      if (result.copies.has(b.id))
        for (const c of b.cards) {
          const id = c.meta?.destinationId
          if (typeof id === 'string' && replacements.has(id))
            c.meta!.destinationId = replacements.get(id)
        }
  }
  l.revision++
  return result
}
