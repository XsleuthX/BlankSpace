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
const icons = {
  canvas: LayoutGrid,
  map: Network,
  table: Table2,
  mood: GalleryVerticalEnd,
  flow: Workflow,
}
const types = ['canvas', 'map', 'table', 'mood'] as const
export function PageStrip({
  project,
  view,
  open,
  newPage,
  context,
  manage,
  settings,
  disabled,
}: {
  project: Project
  view: View
  open: (id: string) => void
  newPage: () => void
  context: (id: string) => void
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
              onContextMenu={(e) => {
                e.preventDefault()
                if (!disabled) context(p.id)
              }}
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
  entry,
  projects,
}: {
  library: Library
  board: Board
  selected: string[]
  view: View
  initial: 'add' | 'list'
  run: (a: PageAction) => Promise<void>
  close: () => void
  entry?: { id: string; op?: 'clear' | 'delete' }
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
  const [menu, more] = useState(entry?.op ? '' : entry?.id || '')
  const [op, operate] = useState<import('./workspace').Batch['op'] | undefined>(entry?.op)
  const [trash, bin] = useState(false),
    [filter, filterBy] = useState(''),
    [kind, kindBy] = useState('')
  const [ids, check] = useState<string[]>(entry?.op ? [entry.id] : [])
  const last = useRef('')
  const all = trash ? project.trash || [] : project.pages
  const visible = all.filter(
    (t) => (!kind || t.view === kind) && t.name.toLowerCase().includes(filter.toLowerCase()),
  )
  const [dest, setDest] = useState(''),
    [newName, setNewName] = useState('Moved pages')
  const runs = new Set(all.filter((t) => ids.includes(t.id) && t.run).map((t) => t.run))
  const linked = all.filter((t) => runs.has(t.run) && !ids.includes(t.id))
  function choose(id: string, shift = false) {
    const i = visible.findIndex((t) => t.id === last.current),
      j = visible.findIndex((t) => t.id === id)
    if (shift && i >= 0 && j >= 0)
      check([
        ...new Set([...ids, ...visible.slice(Math.min(i, j), Math.max(i, j) + 1).map((t) => t.id)]),
      ])
    else check(ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id])
    last.current = id
    operate(undefined)
  }
  useEffect(() => {
    if (entry?.id) document.querySelector('.pg-row.pg-opts')?.scrollIntoView({ block: 'nearest' })
  }, [])
  const labels = {
    move: 'Move',
    delete: 'Delete',
    clear: 'Clear',
    copy: 'Duplicate',
    restore: 'Restore',
    purge: 'Delete permanently',
  }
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
          <div className="bulkTools">
            <input
              type="search"
              placeholder="Search pages"
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            />
            <select aria-label="Filter by view" value={kind} onChange={(e) => kindBy(e.target.value)}>
              <option value="">All views</option>
              {Object.entries(viewName).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                check([])
                operate(undefined)
                more('')
                bin(!trash)
                filterBy('')
                kindBy('')
              }}
            >
              {trash ? 'Pages' : 'Trash (' + (project.trash?.length || 0) + ')'}
            </button>
            <button
              onClick={() => {
                check(visible.map((t) => t.id))
                operate(undefined)
              }}
            >
              Select all
            </button>
            {!!ids.length && (
              <button
                onClick={() => {
                  check([])
                  operate(undefined)
                }}
              >
                Deselect ({ids.length})
              </button>
            )}
          </div>
          {!!ids.length && (
            <div className="bulk35">
              <div className="bulkTools">
                <b>{ids.length} selected</b>
                {(trash
                  ? (['restore', 'purge'] as const)
                  : (['move', 'copy', 'clear', 'delete'] as const)
                ).map((k) => (
                  <button
                    className={op === k ? 'primary' : 'control'}
                    key={k}
                    onClick={() => operate(k)}
                  >
                    {labels[k]}
                  </button>
                ))}
              </div>
              {linked.length > 0 && (
                <button onClick={() => check([...ids, ...linked.map((t) => t.id)])}>
                  Include {linked.length} linked research pages
                </button>
              )}
              {op && (
                <>
                  <p>
                    {labels[op]}{' '}
                    {ids.length === 1 ? all.find((t) => t.id === ids[0])?.name : ids.length + ' pages'}?{' '}
                    {op === 'delete' || op === 'clear'
                      ? 'Recover the previous content in Trash.'
                      : op === 'purge'
                        ? 'This cannot be undone.'
                        : ''}
                  </p>
                  {op === 'move' && (
                    <div className="bulkTools">
                      <select
                        aria-label="Move to project"
                        value={dest}
                        onChange={(e) => setDest(e.target.value)}
                      >
                        <option value="">New project</option>
                        {others.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      {!dest && (
                        <input
                          aria-label="Destination name"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                        />
                      )}
                    </div>
                  )}
                  <div className="bulkTools">
                    <button onClick={() => operate(undefined)}>Cancel</button>
                    <button
                      disabled={busy || (!trash && linked.length > 0 && ['move', 'copy'].includes(op))}
                      className="primary"
                      onClick={() => act({ type: 'batch', op, ids, projectId: dest, name: newName })}
                    >
                      Confirm {labels[op].toLowerCase()}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <section className="pg-list" aria-label="Pages in this project">
            {!visible.length && <p>{trash ? 'No matching pages in Trash.' : 'No matching pages.'}</p>}
            {visible.map((t) => {
              const i = project.pages.indexOf(t)
              const active = t.id === project.activePage
              const Icon = icons[active ? view : t.view]
              return (
                <div key={t.id} className={active ? 'pg-current' : ''}>
                  <div className="pg-row">
                    <input
                      type="checkbox"
                      aria-label={'Select ' + t.name}
                      checked={ids.includes(t.id)}
                      onChange={(e) => choose(t.id, (e.nativeEvent as MouseEvent).shiftKey)}
                    />
                    {trash ? (
                      <button className="pg-name" onClick={() => choose(t.id)}>
                        {t.name}
                      </button>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                  {!trash && t.id === menu && (
                    <div className="pg-row pg-opts">
                      <button onClick={() => edit('rename', t)}>
                        <Pencil />
                        Rename
                      </button>
                      {t.run && (
                        <button
                          onClick={() => {
                            check(project.pages.filter((p) => p.run === t.run).map((p) => p.id))
                            operate(undefined)
                            more('')
                          }}
                        >
                          Select result
                        </button>
                      )}
                      <button
                        onClick={() => (t.run ? (check([t.id]), operate('copy')) : edit('copy', t))}
                      >
                        <Copy />
                        Duplicate
                      </button>
                      {
                        <button
                          onClick={() => {
                            check([t.id])
                            operate('move')
                          }}
                        >
                          <FolderInput />
                          Move
                        </button>
                      }
                      {
                        <button
                          className="dangerText"
                          onClick={() => {
                            check([t.id])
                            operate('delete')
                          }}
                        >
                          <Trash2 />
                          Delete
                        </button>
                      }
                      {
                        <button
                          className="dangerText"
                          onClick={() => {
                            check([t.id])
                            operate('clear')
                          }}
                        >
                          Clear page
                        </button>
                      }
                    </div>
                  )}
                </div>
              )
            })}
          </section>
          <p>Shift-click checkboxes to select a range. Trash stays in this browser.</p>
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
                  <button
                    type="button"
                    aria-pressed={populate === 'empty'}
                    onClick={() => fill('empty')}
                  >
                    <SquareDashed />
                    Blank page
                  </button>
                  <button
                    type="button"
                    aria-pressed={populate === 'chosen'}
                    onClick={() => fill('chosen')}
                  >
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
