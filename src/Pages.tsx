import { withShots } from './storyboard'
import { useState, useRef, useEffect } from 'react'
import {
  Layers,
  Plus,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  Pencil,
  Trash2,
  FolderInput,
  Network,
  LayoutGrid,
  Table2,
  GalleryVerticalEnd,
  Workflow,
  Settings2,
  FilePlus2,
  SquareDashed,
  Files,
  FolderOpen,
  Ellipsis,
} from 'lucide-react'
import { type Board, type View, fresh, remap } from './model'
import { members } from './groups'
import {
  type Project,
  type Page,
  type Library,
  type PageAction,
  currentProject,
  currentPage,
} from './workspace'
import { viewName } from './workflow'
const icons = { canvas: LayoutGrid, map: Network, table: Table2, mood: GalleryVerticalEnd, flow: Workflow }
const types = ['canvas', 'map', 'table', 'mood'] as const
export function PageStrip({
  project,
  view,
  open,
  newPage,
  manage,
  settings,
  disabled,
}: {
  project: Project
  view: View
  open: (id: string) => void
  newPage: () => void
  manage: () => void
  settings: () => void
  disabled: boolean
}) {
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [project.activePage, project.pages])
  return (
    <div className="pageBar">
      <button title="Manage pages" onClick={manage} disabled={disabled}>
        <Layers size={16} />
        <span>Pages</span>
        <small>{project.pages.length}</small>
      </button>
      <div className="pg-scroll" role="navigation" aria-label="Project pages">
        {project.pages.map((p) => {
          const current = p.id === project.activePage
          const mode = current ? view : p.view
          const Icon = icons[mode]
          return (
            <button
              key={p.id}
              ref={current ? active : null}
              disabled={disabled}
              title={current ? 'Manage ' + p.name : p.name + ' · ' + viewName[mode]}
              aria-current={current ? 'page' : undefined}
              onClick={() => (current ? manage() : open(p.id))}
            >
              <Icon size={15} />
              <span>{p.name}</span>
              {current && <ChevronDown size={13} />}
            </button>
          )
        })}
      </div>
      <button
        className="pg-add"
        onClick={newPage}
        disabled={disabled}
        title="New page"
        aria-label="New page"
      >
        <Plus size={17} />
        <span>New page</span>
      </button>
      <button className="pg-settings" onClick={settings} title="Settings">
        <Settings2 size={17} />
      </button>
    </div>
  )
}
type Edit = 'rename' | 'copy' | 'delete' | 'move' | 'add' | 'list'
function nextName(p: Project) {
  let i = p.pages.length + 1
  while (p.pages.some((page) => page.name === 'Page ' + i)) i++
  return 'Page ' + i
}
export function Pages({
  library,
  board,
  selected,
  view,
  initial,
  run,
  close,
  clear,
  projects,
}: {
  library: Library
  board: Board
  selected: string[]
  view: View
  initial: 'add' | 'list'
  run: (a: PageAction) => Promise<void>
  close: () => void
  clear: () => void
  projects: () => void
}) {
  const project = currentProject(library)
  const [mode, set] = useState<Edit>(initial)
  const [target, pick] = useState(currentPage(project).id)
  const [name, type] = useState(nextName(project))
  const [start, layout] = useState<View>(view === 'flow' ? 'canvas' : view)
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [populate, fill] = useState<'empty' | 'chosen'>('empty')
  const [menu, more] = useState('')
  const others = library.projects.filter((p) => p.id !== project.id && !p.template)
  const [destination, moveTo] = useState(others[0]?.id || '')
  const neighbours = withShots(board.cards, [...members(board.cards, selected)])
  const page = project.pages.find((t) => t.id === target) || currentPage(project)
  const edit = (mode: Edit, t: Page = page) => {
    more('')
    report('')
    pick(t.id)
    type(mode === 'add' ? nextName(project) : mode === 'copy' ? t.name + ' copy' : t.name)
    set(mode)
  }
  async function act(a: PageAction) {
    if (busy) return
    wait(true)
    report('')
    try {
      await run(a)
      if (
        a.type === 'orderPage' ||
        a.type === 'deletePage' ||
        a.type === 'movePage' ||
        a.type === 'renamePage'
      ) {
        set('list')
        more('')
      } else close()
    } catch (e) {
      report(e instanceof Error ? e.message : String(e))
    } finally {
      wait(false)
    }
  }
  const title = {
    rename: 'Rename page',
    copy: 'Duplicate page',
    delete: 'Delete page',
    move: 'Move page',
    add: 'New page',
    list: 'Pages',
  }[mode]
  const named = ['add', 'rename', 'copy'].includes(mode)
  return (
    <div className="pg-manager">
      {mode === 'list' ? (
        <>
          <div className="pg-actions">
            <button className="control" onClick={projects}>
              <FolderOpen />
              Project library
            </button>
            <button className="primary" onClick={() => edit('add')}>
              <Plus />
              New page
            </button>
          </div>
          <section className="pg-list" aria-label="Pages in this project">
            {project.pages.map((t, i) => {
              const active = t.id === project.activePage
              const Icon = icons[active ? view : t.view]
              return (
                <div key={t.id} className={active ? 'pg-current' : ''}>
                  <div className="pg-row">
                    <button
                      disabled={busy}
                      className="pg-name"
                      onClick={() => (active ? close() : act({ type: 'selectPage', id: t.id }))}
                    >
                      <Icon />
                      <span>{t.name}</span>
                      {active && <Check size={15} />}
                    </button>
                    <button
                      disabled={busy || !i}
                      title={'Move ' + t.name + ' up'}
                      onClick={() => act({ type: 'orderPage', id: t.id, by: -1 })}
                    >
                      <ChevronUp />
                    </button>
                    <button
                      disabled={busy || i === project.pages.length - 1}
                      title={'Move ' + t.name + ' down'}
                      onClick={() => act({ type: 'orderPage', id: t.id, by: 1 })}
                    >
                      <ChevronDown />
                    </button>
                    <button
                      aria-expanded={t.id === menu}
                      title={'Options for ' + t.name}
                      onClick={() => more(t.id === menu ? '' : t.id)}
                    >
                      <Ellipsis />
                    </button>
                  </div>
                  {t.id === menu && (
                    <div className="pg-row pg-opts">
                      <button onClick={() => edit('rename', t)}>
                        <Pencil />
                        Rename
                      </button>
                      <button onClick={() => edit('copy', t)}>
                        <Copy />
                        Duplicate
                      </button>
                      {project.pages.length > 1 && others.length > 0 && (
                        <button onClick={() => edit('move', t)}>
                          <FolderInput />
                          Move
                        </button>
                      )}
                      {project.pages.length > 1 && (
                        <button className="dangerText" onClick={() => edit('delete', t)}>
                          <Trash2 />
                          Delete
                        </button>
                      )}
                      {active && (
                        <button className="dangerText" onClick={clear}>
                          Clear page
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </section>
          <p>Choose a page to open it. Use its menu to rename or duplicate it.</p>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (named && !name.trim()) return
            if (mode === 'add') {
              let seed: Board | undefined
              if (populate === 'chosen') {
                const source = board.cards.filter((c) => neighbours.has(c.id))
                const part = remap(source, board.edges, 0, 0)
                seed = { ...fresh(), cards: part.cards, edges: part.edges }
              }
              void act({ type: 'newPage', name, view: start, seed })
            }
            if (mode === 'rename' || mode === 'copy')
              void act({ type: mode === 'rename' ? 'renamePage' : 'duplicatePage', id: page.id, name })
            if (mode === 'delete') void act({ type: 'deletePage', id: page.id })
            if (mode === 'move') void act({ type: 'movePage', id: page.id, projectId: destination })
          }}
        >
          {initial === 'list' && <strong>{title}</strong>}
          {named && (
            <label>
              Page name
              <input
                key={mode}
                autoFocus
                maxLength={120}
                onFocus={(e) => e.target.select()}
                value={name}
                onChange={(e) => type(e.target.value)}
              />
            </label>
          )}
          {mode === 'add' && (
            <>
              <div>
                <span>Start in</span>
                <div className="pg-options">
                  {types.map((v) => {
                    const Icon = icons[v]
                    return (
                      <button key={v} type="button" aria-pressed={start === v} onClick={() => layout(v)}>
                        <Icon />
                        {viewName[v]}
                      </button>
                    )
                  })}
                </div>
              </div>
              {selected.length > 0 && (
                <div className="pg-source">
                  <button type="button" aria-pressed={populate === 'empty'} onClick={() => fill('empty')}>
                    <SquareDashed />
                    Blank page
                  </button>
                  <button type="button" aria-pressed={populate === 'chosen'} onClick={() => fill('chosen')}>
                    <Files />
                    Copy {neighbours.size} selected
                  </button>
                </div>
              )}
              <p>Each page has its own cards. You can switch views at any time.</p>
            </>
          )}
          {mode === 'copy' && <p>This creates an independent copy of the page and its cards.</p>}
          {mode === 'delete' && (
            <p>Delete “{page.name}” and its cards from this project? This cannot be undone.</p>
          )}
          {mode === 'move' && (
            <label>
              Move “{page.name}” to
              <select value={destination} onChange={(e) => moveTo(e.target.value)}>
                {others.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="end">
            <button type="button" onClick={() => (initial === 'add' ? close() : edit('list'))}>
              Cancel
            </button>
            <button
              type="submit"
              className={mode === 'delete' ? 'danger' : 'primary'}
              disabled={busy || (named && !name.trim())}
            >
              {mode === 'add' ? (
                <>
                  <FilePlus2 />
                  Create page
                </>
              ) : (
                title
              )}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="dangerText">
          {error}
        </p>
      )}
    </div>
  )
}
