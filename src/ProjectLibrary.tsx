import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  Boxes,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GalleryVerticalEnd,
  GitBranch,
  Grid2x2,
  Inbox,
  Layers,
  LibraryBig,
  Monitor,
  Network,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
  Download,
  X,
} from 'lucide-react'
import type { Library, LibraryAction } from './workspace'
import './project-library.css'

type Project = Library['projects'][number]
type FolderItem = Library['folders'][number]
type Item = Project | FolderItem
type Action = Exclude<LibraryAction['type'], 'open' | 'import' | 'export' | 'builtins'>
type Edit = { type: Action; item?: Item; name: string; folderId: string }
type Props = {
  library: Library
  run: (action: LibraryAction) => Promise<void>
  close: () => void
  initialTemplates?: boolean
}
const icon = { canvas: Grid2x2, map: Network, table: Table2, mood: GalleryVerticalEnd, flow: GitBranch }
const names = { canvas: 'Canvas', map: 'Mind map', table: 'Table', mood: 'Mood board', flow: 'Workflow' }
const labels = {
  newProject: ['New project', 'Create project'],
  newFolder: ['New folder', 'Create folder'],
  rename: ['Rename', 'Rename'],
  move: ['Move', 'Move'],
  delete: ['Delete', 'Delete'],
  duplicate: ['Duplicate', 'Duplicate'],
  saveTemplate: ['Save as template', 'Save template'],
  useTemplate: ['New project from template', 'Create project'],
}
const all = '*' // Empty folderId already means unfiled.
const itemType = (item: Item) => ('pages' in item ? (item.template ? 'template' : 'project') : 'folder')
const countPages = (n: number) => n + (n === 1 ? ' page' : ' pages')

// Keep the same folder order in the desktop tree, the mobile picker and Move.
function outline(folders: FolderItem[]) {
  const children = new Map<string, FolderItem[]>()
  for (const f of folders) {
    if (!children.has(f.folderId)) children.set(f.folderId, [])
    children.get(f.folderId)!.push(f)
  }
  const paths = new Map<string, string>()
  const ordered: { f: FolderItem; path: string; parents: string[] }[] = []
  function add(id: string, path: string, parents: string[]) {
    for (const f of (children.get(id) || []).sort((a, b) => a.name.localeCompare(b.name))) {
      if (paths.has(f.id)) continue
      const full = path ? path + ' / ' + f.name : f.name
      paths.set(f.id, full)
      ordered.push({ f, path: full, parents })
      add(f.id, full, [...parents, f.id])
    }
  }
  add('', '', [])
  return { paths, ordered }
}

export function ProjectLibrary({ library, run, close, initialTemplates = false }: Props) {
  const { folders, projects, activeProject } = library
  const active = projects.find((p) => p.id === activeProject)
  const [templates, tab] = useState(initialTemplates)
  const [location, locate] = useState(all)
  const [query, search] = useState('')
  const [menu, expand] = useState('')
  const [edit, setEdit] = useState<Edit>()
  const [folderRequest, created] = useState<{ name: string; parent: string; prior: Set<string> }>()
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  const dialog = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLFormElement>(null)
  const { paths, ordered } = useMemo(() => outline(folders), [folders])
  const selected = folders.find((f) => f.id === location)
  const current = selected?.id ?? (location === '' ? '' : all)
  const phrase = query.trim().toLocaleLowerCase()
  const scoped = projects.filter((p) =>
    phrase
      ? [p.name, paths.get(p.folderId), ...p.pages.map((page) => page.name)].some((value) =>
          value?.toLocaleLowerCase().includes(phrase),
        )
      : current === all || current === p.folderId,
  )
  const rows = scoped
    .filter((p) => p.template === templates)
    .sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name))
  const currentType = templates ? 'Templates' : 'Projects'
  const activeName = active?.name || 'current project'

  useEffect(() => {
    dialog.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (edit) {
      const field = editor.current?.querySelector('input,select,button')
      if (field instanceof HTMLElement) field.focus({ preventScroll: true })
      if (field instanceof HTMLInputElement) field.select()
    }
  }, [edit?.type])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [templates, current, phrase])

  // A new folder becomes the destination of the next project, including on phones.
  useEffect(() => {
    if (!folderRequest) return
    const fresh = folders.find(
      (f) =>
        f.folderId === folderRequest.parent &&
        f.name === folderRequest.name &&
        !folderRequest.prior.has(f.id),
    )
    if (fresh) {
      locate(fresh.id)
      created(undefined)
    }
  }, [folderRequest, folders])

  function browse(folder: string, type = templates) {
    locate(folder)
    tab(type)
    search('')
    expand('')
    warn('')
  }
  function begin(type: Action, item?: Item) {
    warn('')
    expand('')
    const folderId =
      type === 'saveTemplate' && selected ? selected.id : (item?.folderId ?? selected?.id ?? '')
    const name = item ? item.name + (type === 'duplicate' ? ' copy' : '') : ''
    setEdit({ type, item, name, folderId })
  }
  function cancel() {
    setEdit(undefined)
    warn('')
    dialog.current?.focus({ preventScroll: true })
  }
  function keydown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === 'Escape' && (edit || menu)) {
      e.preventDefault()
      if (!pending) edit ? cancel() : expand('')
    }
    if (e.key !== 'Tab') return
    const nodes = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled'),
    ).filter((el) => el.getClientRects().length)
    if (!nodes.length) return e.preventDefault()
    if (e.shiftKey && (e.target === nodes[0] || e.target === e.currentTarget)) {
      e.preventDefault()
      nodes[nodes.length - 1].focus()
    } else if (!e.shiftKey && e.target === nodes[nodes.length - 1]) {
      e.preventDefault()
      nodes[0].focus()
    }
  }
  async function perform(action: LibraryAction) {
    if (pending) return
    wait(true)
    warn('')
    try {
      await run(action)
      if (action.type === 'saveTemplate' || action.type === 'duplicate') {
        browse(action.folderId, action.type === 'saveTemplate' || templates)
      } else if (action.type === 'move' && edit?.item && 'pages' in edit.item) browse(action.folderId)
      else if (action.type === 'newFolder') {
        browse(action.folderId || all)
        created({ name: action.name, parent: action.folderId, prior: new Set(folders.map((f) => f.id)) })
      } else if (action.type === 'delete' && action.id === current) browse(edit?.item?.folderId || all)
      else if (action.type === 'rename' && phrase) search('')
      cancel()
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to save. Please try again.')
    } finally {
      wait(false)
    }
  }
  function submit(d: Edit) {
    const { type, item, folderId } = d
    const name = d.name.trim()
    if (type === 'newProject' || type === 'newFolder') return perform({ type, name, folderId })
    if (!item) return
    const id = item.id
    if (type === 'delete') return perform({ type, id })
    if (type === 'rename') return perform({ type, id, name })
    if (type === 'move') return perform({ type, id, folderId })
    return perform({ type, id, name, folderId })
  }

  function actions(item: Item) {
    const folder = !('pages' in item)
    const blocked =
      item.id === activeProject || (folder && [...projects, ...folders].some((p) => p.folderId === item.id))
    return (
      <div className="pl-actions" role="group" aria-label={'Manage ' + item.name}>
        <button onClick={() => begin('rename', item)}>
          <Pencil />
          Rename
        </button>
        <button onClick={() => begin('move', item)}>
          <FolderInput />
          Move
        </button>
        {!folder && (
          <button onClick={() => begin('duplicate', item)}>
            <Copy />
            Duplicate
          </button>
        )}
        {!folder && !item.template && item.id !== activeProject && (
          <button
            aria-label={'Save “' + item.name + '” as template'}
            onClick={() => begin('saveTemplate', item)}
          >
            <Layers />
            Save as template
          </button>
        )}
        <button
          className="pl-delete"
          disabled={blocked}
          title={
            blocked
              ? folder
                ? 'Move everything out of this folder before deleting it'
                : 'Open another project before deleting this one'
              : 'Delete'
          }
          onClick={() => begin('delete', item)}
        >
          <Trash2 />
          Delete
        </button>
        {blocked && folder && <small>Only empty folders can be deleted.</small>}
      </div>
    )
  }
  const more = (item: Item) => (
    <button
      className="pl-more"
      onClick={() => expand(menu === item.id ? '' : item.id)}
      aria-expanded={menu === item.id}
      title={'Manage ' + itemType(item) + ' “' + item.name + '”'}
    >
      <Ellipsis size={19} />
    </button>
  )
  const newFolder = (
    <button title="New folder" onClick={() => begin('newFolder')}>
      <FolderPlus />
      <span>New folder</span>
    </button>
  )
  function picker(value: string, change: (v: string) => void, label: string, except?: string) {
    return (
      <div className="pl-picker">
        <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
          {!edit && <option value={all}>All folders</option>}
          <option value="">
            {edit && (edit.type === 'newFolder' || (edit.item && !('pages' in edit.item)))
              ? 'Top level'
              : 'Unfiled'}
          </option>
          {ordered.map(({ f, path, parents }) =>
            except && (except === f.id || parents.includes(except)) ? null : (
              <option key={f.id} value={f.id}>
                {path}
              </option>
            ),
          )}
        </select>
        <ChevronDown size={16} />
      </div>
    )
  }
  function form(d: Edit) {
    const { type, item, folderId, name } = d
    const rename = type === 'rename'
    const deleting = type === 'delete'
    const moving = type === 'move'
    const target = item ? itemType(item) : ''
    const field =
      type === 'newFolder'
        ? 'Folder'
        : type === 'saveTemplate'
          ? 'Template'
          : type === 'newProject' || type === 'useTemplate'
            ? 'Project'
            : target[0]?.toUpperCase() + target.slice(1)
    const folder = field === 'Folder'
    const title =
      labels[type][0] +
      (item && ['rename', 'move', 'delete', 'duplicate'].includes(type) ? ' ' + target : '')
    return (
      <form
        className="pl-form"
        ref={editor}
        onSubmit={(e) => {
          e.preventDefault()
          void submit(d)
        }}
      >
        <div>
          <h3>
            {title}
            {deleting ? '?' : ''}
          </h3>
          {deleting ? (
            <p>
              This will permanently delete “{item?.name}”{item && 'pages' in item && ' and all its pages'}{' '}
              from this browser. This cannot be undone.
            </p>
          ) : moving ? (
            <p>Choose where to keep “{item?.name}”.</p>
          ) : type === 'saveTemplate' ? (
            <p>
              Copy all pages and their contents from “{item?.name}”. Future edits to the project leave the
              template unchanged.
            </p>
          ) : type === 'useTemplate' ? (
            <p>Start with an independent copy of “{item?.name}”.</p>
          ) : type === 'duplicate' ? (
            <p>Copy every page in “{item?.name}”.</p>
          ) : null}
        </div>
        {!deleting && !moving && (
          <label>
            {field} name
            <input
              required
              value={name}
              maxLength={140}
              placeholder={'Untitled ' + field.toLowerCase()}
              onChange={(e) => setEdit({ ...d, name: e.target.value })}
            />
          </label>
        )}
        {!deleting && !rename && (
          <label>
            {folder ? 'Parent folder' : 'Folder'}
            {picker(
              folderId,
              (id) => setEdit({ ...d, folderId: id }),
              folder ? 'Parent folder' : 'Folder',
              folder ? item?.id : undefined,
            )}
          </label>
        )}
        <div className="pl-end">
          <button type="button" disabled={pending} onClick={cancel}>
            Cancel
          </button>
          <button
            type="submit"
            className={deleting ? 'danger' : 'primary'}
            disabled={pending || (moving ? folderId === item?.folderId : !deleting && !name.trim())}
          >
            {pending ? 'Saving…' : labels[type][1]}
          </button>
        </div>
      </form>
    )
  }

  return (
    <section
      className={'pl panel' + (edit ? ' pl-edit' : '')}
      role="dialog"
      aria-label="Project library"
      aria-modal="true"
      aria-busy={pending}
      ref={dialog}
      tabIndex={-1}
      onKeyDown={keydown}
    >
      <div className="pl-header">
        <LibraryBig size={21} />
        <h2>Project library</h2>
        {!edit && (
          <div className="pl-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search library"
              placeholder="Search all folders and pages"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                expand('')
              }}
            />
          </div>
        )}
        <button title="Close" disabled={pending} onClick={close}>
          <X />
        </button>
      </div>
      {error && (
        <div className="pl-error" role="alert">
          {error}
        </div>
      )}
      {edit ? (
        form(edit)
      ) : (
        <>
          <div className="pl-content">
            <aside className="pl-sidebar" aria-label="Project folders">
              <div className="pl-folderTools">
                {picker(current, (id) => browse(id), 'Browse folders')}
                {newFolder}
                {selected && <span className="pl-mobile">{more(selected)}</span>}
              </div>
              {selected && menu === selected.id && <div className="pl-mobile">{actions(selected)}</div>}
              <div className="pl-tree">
                <button aria-pressed={current === all} onClick={() => browse(all)}>
                  <Boxes />
                  All folders
                </button>
                <button aria-pressed={current === ''} onClick={() => browse('')}>
                  <Inbox />
                  Unfiled
                </button>
                {ordered.map(({ f, path, parents }) => (
                  <div key={f.id}>
                    <div className="pl-folder" data-current={current === f.id}>
                      <button
                        title={path}
                        aria-pressed={current === f.id}
                        onClick={() => browse(f.id)}
                        style={{ paddingLeft: 10 + Math.min(5, parents.length) * 14 }}
                      >
                        {current === f.id ? <FolderOpen /> : <Folder />}
                        <span>{f.name}</span>
                      </button>
                      {more(f)}
                    </div>
                    {menu === f.id && actions(f)}
                  </div>
                ))}
              </div>
            </aside>
            <div className="pl-main">
              <div className="pl-tabs">
                {[false, true].map((t) => (
                  <button
                    key={String(t)}
                    aria-label={t ? 'Templates' : 'Projects'}
                    aria-pressed={templates === t}
                    onClick={() => {
                      tab(t)
                      expand('')
                    }}
                  >
                    {t ? 'Templates' : 'Projects'}{' '}
                    <span>{scoped.filter((p) => p.template === t).length}</span>
                  </button>
                ))}
                {templates ? (
                  <button className="control" onClick={() => void perform({ type: 'builtins' })}>
                    <Layers />
                    Built-in templates
                  </button>
                ) : (
                  <button className="primary" onClick={() => begin('newProject')}>
                    <Plus />
                    New project
                  </button>
                )}
              </div>
              <div className="pl-items" ref={list}>
                {phrase && <small className="pl-hint">Results from all folders</small>}
                {rows.map((p) => {
                  const page = p.pages.find((page) => page.id === p.activePage) || p.pages[0]
                  const view = page?.view || 'canvas'
                  const Icon = p.template ? Layers : icon[view]
                  const isOpen = activeProject === p.id
                  const path = paths.get(p.folderId) || 'Unfiled'
                  return (
                    <div key={p.id} className="pl-item">
                      <div className="pl-row">
                        <button
                          className="pl-open"
                          onClick={() =>
                            p.template ? begin('useTemplate', p) : void perform({ type: 'open', id: p.id })
                          }
                          aria-label={
                            p.template ? 'Use template “' + p.name + '”' : 'Open “' + p.name + '”'
                          }
                          title={p.template ? 'Use template “' + p.name + '”' : 'Open “' + p.name + '”'}
                        >
                          <span className={'pl-icon pl-' + (p.template ? 'template' : view)}>
                            <Icon size={19} />
                          </span>
                          <span className="pl-label">
                            <span className="pl-name">{p.name}</span>
                            <span className="pl-path" title={path}>
                              {countPages(p.pages.length)} · {path}
                            </span>
                          </span>
                          {isOpen && (
                            <span className="pl-current">
                              <Check size={14} />
                              Current
                            </span>
                          )}
                          {p.template && <span className="pl-use">Use</span>}
                          <time title={names[view] + ' · ' + new Date(p.updated).toLocaleString()}>
                            {new Date(p.updated).toLocaleDateString(undefined, {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </time>
                        </button>
                        {more(p)}
                      </div>
                      {menu === p.id && actions(p)}
                    </div>
                  )
                })}
                {!rows.length && (
                  <div className="pl-blank">
                    {phrase ? <Search /> : templates ? <Layers /> : <FolderOpen />}
                    <h3>
                      {phrase
                        ? 'No matching ' + currentType.toLowerCase()
                        : 'No ' + currentType.toLowerCase() + ' here yet'}
                    </h3>
                    {phrase ? (
                      <button className="control" onClick={() => search('')}>
                        Clear search
                      </button>
                    ) : templates ? (
                      <p>Save the current project as a template or choose a built-in starting point.</p>
                    ) : (
                      <p>Create a project here or move one into this folder.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="pl-foot">
            <div title={activeName}>
              <Monitor size={15} />
              <span>Browser library</span>
            </div>
            <button onClick={() => void perform({ type: 'import' })}>
              <Upload />
              Import
            </button>
            <button title={'Export “' + activeName + '”'} onClick={() => void perform({ type: 'export' })}>
              <Download />
              Export
            </button>
            {active && (
              <button
                title={'Save “' + activeName + '” as a template'}
                onClick={() => begin('saveTemplate', active)}
              >
                <Layers />
                Save as template
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
