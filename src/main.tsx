import { addPhotos } from './photoResearch'
import { ResearchJump, OpenResearchPage } from './ResearchCards'
import { StoryPanel } from './StoryPanel'
import { storyIntent } from './assembly'
import { BridgePanel, type Reader } from './BridgePanel'
import { applySelection, requestFor } from './bridge'
import { LivePanel, LiveButton } from './LivePanel'
import { Room, invite, type RoomInfo } from './room'
import { storyboardView, moveShot, newShot, withShots } from './storyboard'
import {saveDesign} from './design'
import type { MenuState } from './QuickMenu'
import type { Route } from './wires'
import type { ViewEdge } from './mapView'
import { MapTools, useMapView } from './MapTools'
import { hasAsset, assetSummary } from './assets'
import { PDFJump, type JumpRequest } from './PdfReader'
import { childPosition } from './placement'
import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Palette,
  MousePointer2,
  Hand,
  ChevronDown,
  ChevronRight,
  Redo2,
  Undo2,
  Plus,
  ImagePlus,
  Upload,
  Download,
  Trash2,
  StickyNote,
  Type,
  ListTodo,
  Layers,
  LayoutGrid,
  Workflow,
  Waypoints,
  Table2,
  Network,
  Settings2,
  Folder,
  PanelLeft,
  X,
  FileJson,
  Paperclip,
  CheckCheck,
  CircleHelp,
  Copy,
  Pencil,
  FileUp,
  FileDown,
  GalleryVerticalEnd,
  ChevronLeft,
  Focus,
  Sun,
  Moon,
} from 'lucide-react'
import {
  type Board,
  type Card,
  type Edge,
  type Point,
  type Kind,
  type View,
  type Flow,
  type Output,
  uid,
  card,
  fresh,
  remap,
  openPosition,
  bounds,
  titleOf,
} from './model'
import { sample, timelineDemo } from './sample'
import { requestPlan } from './ai'
import { AISettings } from './AISettings'
import { timelineDefaults, timelineSummary } from './timeline'
import { nodeSummary } from './nodes'
import { newsroom } from './newsroom'
import {
  documentQuote,
  isMedia,
  sizeFor,
  measureFile,
  fileKind,
  initialContent,
  suggestKind,
  attachedFields,
  borrowedMedia,
} from './capture'
import { linked as creativeLinks, creativeDefaults, chartFromFrame } from './creative'
import { AddMenu } from './AddMenu'
import {
  canvasPatch,
  groupLocks,
  isLocked,
  lockedByGroup,
  erase,
  fitAncestors,
  fitFrame,
  frameSelection,
  captureTargets,
  isFrame,
  members,
  migrateGroups,
  reassign,
  dropTarget,
} from './groups'
import {
  type Parsed,
  readBoard,
  loadLibrary,
  writeChanges,
  useTemporaryStorage,
  transientStorage,
  download,
  portable,
  writeBoard,
  send,
  parse,
  combine,
  stash,
  importAssets,
  temporary,
} from './projects'
import {
  advance,
  steps,
  viewName,
  outputName,
  localPlan,
  inputKind,
  analysisCards,
  applyAnalysis,
} from './workflow'
import singaporeStory from './singaporeStory.json'
import { ResearchDock } from './ResearchDock'
import { FlowPanel } from './Flow'
import { Surface, type Camera, type Tool } from './Surface'
import { Inspector } from './Inspector'
import { MediaPreview, label } from './Cards'
import { Collections } from './Collections'
import oldDemo from '../templates/Project/Demo.json'
import oldMood from '../templates/Project/mood-board.json'
import oldOutline from '../templates/Project/video-outline.json'
import oldSub from '../templates/Project/Demo_DualSubMapper.json'
import './app.css'
import './studio.css'
import { Appearance } from './Appearance'
import { ProjectLibrary } from './ProjectLibrary'
import { Pages, PageStrip } from './Pages'
import {
  currentProject,
  currentPage,
  emptyLibrary,
  plan as planWorkspace,
  remember,
  type Library,
  type LibraryAction,
  type WorkspaceAction,
} from './workspace'
import {
  applySettings,
  cloneSettings,
  exportProject,
  parseProject,
  restoreFiles,
  type Package,
} from './projectFile'
import './pages.css'
import './research.css'
const templates = [
  ['Video Outline', oldOutline],
  ['Mood Board', oldMood],
  ['Demo', oldDemo],
  ['Dual Sub Mapper', oldSub],
] as const
const tabs = [
  ['canvas', LayoutGrid],
  ['map', Network],
  ['table', Table2],
  ['mood', GalleryVerticalEnd],
  ['flow', Workflow],
] as const
type Modal =
  | 'assembly'
  | 'reader'
  | 'import'
  | 'export'
  | 'boards'
  | 'clear'
  | 'settings'
  | 'media'
  | 'edge'
  | 'add'
  | 'templates'
  | 'handoff'
  | 'help'
  | 'confirmAI'
  | 'analyze'
  | 'appearance'
  | 'pages'
  | 'newPage'
  | 'myTemplates'
const toolIcons = {
  select: MousePointer2,
  pan: Hand,
  note: StickyNote,
  text: Type,
  task: ListTodo,
  link: Waypoints,
  media: ImagePlus,
  add: Plus,
}
const toolNames = {
  select: 'Select (V)',
  pan: 'Pan (H)',
  note: 'Sticky note (N)',
  text: 'Text card (T)',
  task: 'Checklist',
  link: 'Connect (C)',
  media: 'Upload media',
  add: 'More tools',
}
const blank = () => ({ x: 0, y: 0 })
function App() {
  const [board, render] = useState<Board>(() => fresh()),
    bref = useRef(board),
    history = useRef<Board[]>([]),
    future = useRef<Board[]>([]),
    coalesce = useRef({ time: 0, key: '' })
  const [seedStory, setSeedStory] = useState('')
  function startAssembly(value: string) {
    setSeedStory(value)
    expand(false)
    show('assembly')
  }
  const [reader, setReader] = useState<Reader>()
  function connectReader(step = false, c?: Card, mode: 'jump' | 'refresh' = 'refresh') {
    try {
      setReader({ step, page: board.id, request: c ? requestFor(board, c, mode) : { mode: 'read' } })
      show('reader')
    } catch (e) {
      fail(e)
    }
  }
  const [guest] = useState(() => !!invite(location.hash))
  const [sharing, setSharing] = useState(guest)
  const [session, showSession] = useState<RoomInfo>()
  const room = useRef<Room | null>(null)
  const [ready, setReady] = useState(false),
    [status, saveStatus] = useState('Opening…'),
    [view, viewTo] = useState<View>('canvas'),
    [picked, select] = useState<string[]>([]),
    [tool, setTool] = useState<Tool>('select')
  const [pageEntry, pageMenu] = useState<{ id: string; op?: 'delete' | 'clear' }>()
  const [modal, show] = useState<Modal | null>(null),
    [inspect, edit] = useState(''),
    [source, setSource] = useState(''),
    [media, lightbox] = useState(''),
    [line, setLine] = useState<Edge>(),
    [form, setForm] = useState('')
  const [library, setLibrary] = useState(emptyLibrary),
    live = useRef(library),
    liveView = useRef<View>('canvas'),
    mutating = useRef(false),
    [switching, navigating] = useState(false),
    [bundle, stageProject] = useState<Package>(),
    [asPage, setAsPage] = useState(false),
    [parsed, stage] = useState<Parsed>(),
    [iv, setIv] = useState<View>('canvas'),
    [append, setAppend] = useState(false)
  const [handoff, setHandoff] = useState<Output>('csv'),
    [handoffIds, setIds] = useState<string[]>([]),
    [isStep, pendingStep] = useState(false)
  const [prompt, compose] = useState(''),
    [promptOpen, expand] = useState(false),
    [mode, setMode] = useState<'chat' | 'workflow'>('chat'),
    [ai, setAI] = useState(''),
    [model, setModelEnabled] = useState(false),
    [busy, working] = useState(false)
  const [message, tell] = useState(''),
    [dark, night] = useState(() => {
      try {
        return localStorage.getItem('bs-theme') === 'night'
      } catch {
        return false
      }
    }),
    [focus, setFocus] = useState<string[] | null>(null)
  const [dragging, hover] = useState(false),
    [fileBusy, loading] = useState(false)
  const cam = useRef<Camera>(null),
    input = useRef<HTMLInputElement>(null),
    command = useRef<HTMLTextAreaElement>(null),
    notice = useRef(0),
    generation = useRef(0),
    attach = useRef(''),
    importStep = useRef(false)
  const [playlist, setPlaylist] = useState<string[]>([])
  const [pdfRequest, requestPage] = useState<JumpRequest>()
  const project = library.activeProject ? currentProject(library) : undefined
  const pendingSave = useRef(0)
  const index = useMemo(() => new Map(board.cards.map((c) => [c.id, c])), [board.cards])
  const active = index.get(inspect),
    full = index.get(media),
    selection = new Set(picked),
    chosen = board.cards.filter((c) => selection.has(c.id))
  const shown = useMemo(() => {
    const ids = new Set(focus)
    return focus ? board.cards.filter((c) => ids.has(c.id)) : board.cards
  }, [board.cards, focus])
  const locks = useMemo(() => groupLocks(board.cards), [board.cards])
  const stageCards = useMemo(() => storyboardView(shown, board.edges), [shown, board.edges])
  const mapModel = useMapView(board, shown, view === 'map', !!focus)
  const mapData = mapModel.layout
  const inCollection = view === 'table' || view === 'mood'
  const surfaceKey = JSON.stringify([
    board.id,
    view,
    focus,
    view === 'map' && !focus ? [mapModel.choice, mapModel.focus] : null,
  ])
  const activeView = view === 'map' || view === 'canvas'
  const toast = (s: string) => {
    clearTimeout(notice.current)
    tell(s)
    notice.current = window.setTimeout(() => tell(''), 5000)
  }
  const fail = (e: unknown) => toast(e instanceof Error ? e.message : String(e))
  function update(b: Board) {
    bref.current = b
    render(b)
  }
  function resetHistory() {
    history.current = []
    future.current = []
    coalesce.current.key = ''
  }
  function disconnect(end = false) {
    const r = room.current
    room.current = null
    r?.dispose(end)
    showSession(undefined)
    resetHistory()
    setSharing(false)
    if (guest) window.history.replaceState(null, '', location.pathname)
    toast(
      guest
        ? 'Disconnected. Export this page to keep a copy.'
        : 'Sharing stopped. Changes stay on this page.',
    )
  }
  function joinPage(name: string, link: ReturnType<typeof invite>) {
    if (link && !guest) {
      window.open(
        location.origin + location.pathname + '#live=' + link.key + '.' + link.secret,
        '_blank',
        'noopener,noreferrer',
      )
      setSharing(false)
      return
    }
    if (guest && !link) return toast('Ask the host for a new link.')
    if (room.current || mutating.current || fileBusy || busy) return
    let opened = false
    const next = new Room(
      name,
      (state) => {
        if (room.current !== next) return
        showSession(state)
        if (state.state === 'Ended') {
          room.current = null
          resetHistory()
          toast(
            (state.error || 'Session ended.') +
              (guest ? ' Export a copy to keep your work.' : ' Your local page is still here.'),
          )
        }
        if (state.state === 'Live' && !opened) {
          opened = true
          if (guest) setSharing(false)
        }
      },
      () => {
        if (room.current !== next) return
        const current = bref.current
        const received = next.page.read(current)
        if (!opened && guest) {
          activate(received, 'canvas')
          requestAnimationFrame(() => cam.current?.fit())
        } else {
          // Preserve the local caret when another editor changes the same field.
          const el = document.activeElement
          const focused = el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el : null
          const oldValue = focused?.value || '',
            pos = focused?.selectionStart,
            finish = focused?.selectionEnd
          update(received)
          if (focused && pos != null && finish != null)
            requestAnimationFrame(() => {
              if (document.activeElement !== focused || focused.value === oldValue) return
              let offset = 0
              while (offset < oldValue.length && oldValue[offset] === focused.value[offset]) offset++
              const adjust = (n: number) =>
                n > offset ? Math.max(offset, n + focused.value.length - oldValue.length) : n
              focused.setSelectionRange(adjust(pos), adjust(finish))
            })
        }
      },
    )
    clearUI()
    resetHistory()
    room.current = next
    showSession({ ...next.info, owner: !link })
    void next.start(link, link ? undefined : bref.current)
  }
  useEffect(() => {
    room.current?.point(view, picked[0] || '')
  }, [view, picked, session?.state, session?.peers.length])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (room.current && (room.current.info.pending || room.current.info.owner || guest)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const stop = () => {
      room.current?.dispose()
      room.current = null
      showSession(undefined)
    }
    window.addEventListener('beforeunload', guard)
    window.addEventListener('pagehide', stop)
    return () => {
      stop()
      window.removeEventListener('beforeunload', guard)
      window.removeEventListener('pagehide', stop)
    }
  }, [])
  function commit(b: Board, key = '') {
    const now = Date.now(),
      prev = bref.current
    if (b === prev) return
    if (room.current) {
      if (room.current.info.state === 'Starting' || !room.current.info.url)
        return toast('Wait for the live page to connect.')
      if (b.id !== prev.id) return toast('Leave this session before changing pages.')
      room.current.page.edit(prev, b, key)
      update({ ...b, updated: now })
      return
    }
    if (!key || coalesce.current.key !== key || now - coalesce.current.time > 850)
      history.current = [...history.current.slice(-69), prev]
    coalesce.current = { key, time: now }
    future.current = []
    update({ ...b, updated: now })
  }
  function undo(redo = false) {
    if (room.current) {
      const page = room.current.page
      if (redo) page.undo.redo()
      else page.undo.undo()
      update(page.read(bref.current))
      clearUI()
      return
    }
    const src = redo ? future : history,
      dst = redo ? history : future
    const old = src.current.pop()
    if (!old) return
    dst.current.push(bref.current)
    coalesce.current.key = ''
    update({ ...old, title: bref.current.title, updated: Date.now() })
    clearUI()
    setFocus(null)
  }
  function clearUI() {
    show(null)
    edit('')
    select([])
    setSource('')
    setTool('select')
    expand(false)
  }
  function switchView(v: View, filter: string[] | null = null) {
    if (v !== view || filter !== focus) select([])
    edit('')
    show(null)
    viewTo(v)
    liveView.current = v
    setSource('')
    setTool('select')
    setFocus(filter)
    expand(false)
  }
  async function save(b: Board) {
    const seq = ++generation.current
    const catalog = live.current
    if (!catalog.activeProject || currentProject(catalog).activePage !== b.id) return
    try {
      await writeBoard(b, catalog, liveView.current)
      if (seq === generation.current)
        saveStatus(
          transientStorage() ? 'Export to save' : temporary(b.cards) ? 'Media unsaved' : 'Saved locally',
        )
    } catch (e) {
      if (seq === generation.current) {
        saveStatus('Export to save')
        fail(e)
      }
    }
  }
  function activate(b: Board, next: View) {
    clearTimeout(pendingSave.current)
    history.current = []
    future.current = []
    coalesce.current.key = ''
    update({ ...b, cards: migrateGroups(b.cards) })
    setFocus(null)
    clearUI()
    viewTo(next)
    liveView.current = next
    requestPage(undefined)
    setPlaylist([])
    lightbox('')
    compose('')
    setMode('chat')
  }
  function install(lib: Library) {
    live.current = lib
    setLibrary(lib)
  }
  const reading = (id: string) =>
    id === bref.current.id ? Promise.resolve(bref.current) : readBoard(id)
  async function transact(a: WorkspaceAction, settings?: Package['pages']) {
    if (room.current) throw Error('Leave the live session before changing projects or pages.')
    if (mutating.current) throw Error('Wait for the previous change to finish.')
    const start = bref.current
    const l = structuredClone(live.current)
    remember(l, start, liveView.current)
    clearTimeout(pendingSave.current)
    pendingSave.current = 0
    ++generation.current
    mutating.current = true
    navigating(true)
    try {
      const changes = await planWorkspace(l, a, reading)
      const next = currentPage(currentProject(changes.library))
      if (!changes.removed.includes(start.id) && !changes.writes.some((w) => w.id === start.id))
        changes.writes.push(start)
      const incoming = changes.writes.find((w) => w.id === next.id) || (await reading(next.id))
      if (!incoming) throw Error('The saved page is unavailable.')
      if (bref.current !== start) throw Error('The page changed. Please try again.')
      await writeChanges(changes)
      let ok = true
      for (const b of changes.writes) {
        const origin = changes.copies.get(b.id)
        if (origin && !cloneSettings(origin, b.id, b.cards)) ok = false
      }
      for (const item of settings || []) if (!applySettings(item.board.id, item.settings)) ok = false
      for (const id of changes.removed) applySettings(id)
      if (!ok) toast('Page saved. View settings could not be copied in this browser.')
      install(changes.library)
      if (
        incoming.id !== start.id ||
        (a.type === 'researchPages' && a.useStarter) ||
        (a.type === 'batch' && a.op === 'clear' && a.ids.includes(start.id))
      ) {
        activate(incoming, next.view)
      } else {
        if (start !== incoming) update(incoming)
        if (a.type === 'open') clearUI()
      }
      saveStatus(
        transientStorage()
          ? 'Export to save'
          : temporary(incoming.cards)
            ? 'Media unsaved'
            : 'Saved locally',
      )
    } catch (e) {
      void save(start)
      throw e
    } finally {
      mutating.current = false
      navigating(false)
    }
  }
  async function runLibrary(action: LibraryAction) {
    switch (action.type) {
      case 'import':
      case 'export':
        goModal(action.type)
        return
      case 'builtins':
        goModal('templates')
        return
      default:
        await transact(action)
    }
  }
  async function addProject(b: Board, next: View = 'canvas') {
    await transact({
      type: 'importProject',
      name: b.title,
      pages: [{ board: { ...b, title: 'Page 1' }, view: next }],
      active: 0,
    })
  }
  const switchBoard = (b: Board) => void addProject(b).catch(fail)
  useEffect(() => {
    async function boot() {
      try {
        if (guest) useTemporaryStorage()
        const catalog = guest ? emptyLibrary() : await loadLibrary()
        if (!catalog.activeProject) {
          const b = guest ? fresh('Shared page') : sample()
          const changes = await planWorkspace(
            catalog,
            {
              type: 'importProject',
              name: b.title,
              pages: [{ board: { ...b, title: 'Page 1' }, view: 'canvas' }],
              active: 0,
            },
            readBoard,
          )
          await writeChanges(changes)
          install(changes.library)
          activate(changes.writes[0], 'canvas')
        } else {
          const page = currentPage(currentProject(catalog))
          const saved = await readBoard(page.id)
          if (!saved) throw Error('Saved page unavailable.')
          if (catalog.revision === 0) {
            const result = await planWorkspace(
              catalog,
              { type: 'open', id: catalog.activeProject },
              readBoard,
            )
            await writeChanges(result)
            install(result.library)
          } else install(catalog)
          activate(saved, page.view)
        }
      } catch (e) {
        useTemporaryStorage()
        const b = sample()
        const result = await planWorkspace(
          emptyLibrary(),
          {
            type: 'importProject',
            name: b.title,
            pages: [{ board: { ...b, title: 'Page 1' }, view: 'canvas' }],
            active: 0,
          },
          readBoard,
        )
        await writeChanges(result)
        install(result.library)
        activate(result.writes[0], 'canvas')
        toast('Local storage unavailable. Using a temporary library. Export your work before closing.')
      }
      setReady(true)
    }
    void boot()
  }, [])
  useEffect(() => {
    if (!ready) return
    document.title = project!.name + ' · ' + currentPage(project!).name + ' · BlankSpace'
    saveStatus('Saving…')
    pendingSave.current = window.setTimeout(() => {
      pendingSave.current = 0
      void save(bref.current)
    }, 180)
    const flush = () => {
      if (!pendingSave.current) return
      clearTimeout(pendingSave.current)
      pendingSave.current = 0
      void save(bref.current)
    }
    window.addEventListener('pagehide', flush)
    return () => {
      clearTimeout(pendingSave.current)
      window.removeEventListener('pagehide', flush)
    }
  }, [board, ready, view, project])

  function patch(m: Map<string, Partial<Card>>, key = '') {
    const b = bref.current
    commit({ ...b, cards: b.cards.map((c) => (m.has(c.id) ? { ...c, ...m.get(c.id) } : c)) }, key)
  }
  function change(id: string, p: Partial<Card>, field = '') {
    const before = bref.current,
      old = before.cards.find((c) => c.id === id)
    if (!old) return
    const protectedBy = locks.get(id)
    if (protectedBy) {
      if (
        p.locked !== undefined ||
        p.groupId !== undefined ||
        p.parentId !== undefined ||
        p.kind !== undefined ||
        p.x !== undefined ||
        p.y !== undefined ||
        (p.meta && p.meta.mapSize !== old.meta?.mapSize)
      )
        return toast(lockedByGroup(protectedBy))
      const { w, h, ...safe } = p
      p = safe
    }
    if (p.kind && ['palette', 'chart', 'data'].includes(p.kind) && old.kind !== p.kind)
      p = { ...creativeDefaults(p.kind), ...p }
    if (p.kind && p.kind !== old.kind) {
      const meta = { ...old.meta }
      if (old.kind === 'scene' && before.cards.some((c) => c.kind === 'shot' && c.parentId === id))
        return toast('Move the shots out of this scene first.')
      if (p.kind === 'scene') p = { ...p, w: Math.max(350, old.w), h: Math.max(250, old.h) }
      if (p.kind === 'timeline') {
        const init = timelineDefaults()
        p = { ...p, w: init.w, h: init.h, meta: { ...init.meta, ...meta }, color: undefined }
      }
      if (p.kind === 'group')
        p = { ...p, w: Math.max(380, old.w), h: Math.max(265, old.h), meta: { ...meta, frame: true } }
      if (old.kind === 'group' && isFrame(old) && before.cards.some((c) => c.groupId === id))
        return toast('Ungroup the members before changing the group type.')
    }
    if (p.w || p.h) {
      const cards = before.cards.map((c) => (c.id === id ? { ...c, ...p } : c))
      commit({ ...before, cards: fitAncestors(cards, [id]) }, field ? id + field : '')
    } else patch(new Map([[id, p]]), field ? id + field : '')
  }
  function makeGroup(name?: string) {
    if (!picked.length) {
      add('group', undefined, undefined, name ? { title: name } : {}, !!name)
      return
    }
    try {
      const result = frameSelection(board.cards, picked, name || 'New group')
      commit({ ...board, cards: result.cards })
      clearUI()
      switchView('canvas')
      select([result.group.id])
      edit(result.group.id)
      focusCards([result.group.id])
    } catch (e) {
      fail(e)
    }
  }
  function ungroup(ids: string[]) {
    const groups = ids.filter((id) => {
      const n = index.get(id)
      return n && isFrame(n) && !isLocked(n, locks)
    })
    if (!groups.length) return toast('Select an unlocked group on Canvas.')
    const next = erase(board, groups)
    commit(next)
    clearUI()
    select(
      board.cards
        .filter((n) => groups.includes(n.groupId || '') && !groups.includes(n.id))
        .map((n) => n.id),
    )
    toast('Ungrouped. Cards and research links were kept.')
  }
  function focusCards(ids: string[]) {
    requestAnimationFrame(() => requestAnimationFrame(() => cam.current?.fit(ids)))
  }
  function shotEditor(shot: Card) {
    clearUI()
    select([shot.id])
    edit(shot.id)
    if (shot.parentId && view === 'canvas') focusCards([shot.parentId])
  }
  function add(kind: Kind, at?: Point, parent?: string, props: Partial<Card> = {}, quick = false) {
    const a = view === 'canvas' ? at || cam.current?.center() || blank() : blank(),
      par = parent && index.get(parent)
    if (kind === 'shot' && par && par.kind === 'scene') {
      if (isLocked(par, locks)) return toast('Unlock the storyboard first.')
      const shot = newShot(par)
      commit({ ...board, cards: [...board.cards, shot] })
      shotEditor(shot)
      return
    }
    let n = card({
      kind,
      parentId: parent,
      x: a.x - 134,
      y: a.y - 88,
      ...(kind === 'task'
        ? { title: 'Checklist', body: '[ ] ' }
        : kind === 'note'
          ? { color: '#fff3bb' }
          : kind === 'group'
            ? { title: 'New group', w: 412, h: 315, color: '#855cf0', meta: { frame: true } }
            : kind === 'timeline'
              ? timelineDefaults()
              : kind === 'scene'
                ? { w: 710, h: 330 }
                : isMedia(kind)
                  ? sizeFor(kind)
                  : [
                        'quote',
                        'clip',
                        'story',
                        'question',
                        'claim',
                        'reference',
                        'shot',
                        'source',
                      ].includes(kind)
                    ? { w: 300, h: 218 }
                    : {}),
      ...creativeDefaults(kind),
      ...props,
    })
    const b = bref.current
    let repositioned = false
    if (!par) {
      n.x = a.x - n.w / 2
      n.y = a.y - n.h / 2
      if (!at || view !== 'canvas') {
        const free = openPosition(b.cards, n)
        repositioned = free.x !== n.x || free.y !== n.y
        Object.assign(n, free)
      }
    }
    if (par && isLocked(par, locks) && !['quote', 'clip'].includes(kind))
      return toast(locks.get(par.id) ? lockedByGroup(locks.get(par.id)!) : 'Unlock this card first.')
    if (par && isFrame(par)) {
      if (par.locked) return toast('Unlock the group first.')
      n.parentId = undefined
      n.groupId = par.id
      const siblings = b.cards.filter((s) => s.groupId === par.id)
      n.x = par.x + 24
      n.y = siblings.reduce((v, s) => Math.max(v, s.y + s.h + 20), par.y + 59)
    } else if (par) {
      Object.assign(n, childPosition(b.cards, par, n))
      if (par.groupId && !locks.has(par.id)) n.groupId = par.groupId
    } else if (!isFrame(n) && view === 'canvas' && at) n.groupId = dropTarget(b.cards, n, new Set())
    const updated = [...b.cards, n].map((c) =>
      c.id === parent && !isLocked(c, locks)
        ? { ...c, collapsed: false, meta: { ...c.meta, folded: false } }
        : c,
    )
    commit({
      ...b,
      cards: fitAncestors(updated, [n.id]),
      edges: n.parentId ? [...b.edges, { id: uid(), from: n.parentId, to: n.id }] : b.edges,
    })
    clearUI()
    if (view === 'map' && !isFrame(n) && (!par || mapModel.focus || mapModel.choice.mode !== 'linked'))
      mapModel.update({ mode: 'all', context: true })
    switchView(inCollection && !isFrame(n) ? view : view === 'map' && !isFrame(n) ? 'map' : 'canvas')
    select([n.id])
    if (!quick) edit(n.id)
    if (
      view === 'map' ||
      repositioned ||
      parent ||
      !activeView ||
      kind === 'timeline' ||
      kind === 'group'
    )
      focusCards(parent ? [parent, n.id] : [n.id])
  }
  function remove(ids = picked) {
    const set = new Set(ids.filter((id) => !index.get(id)?.locked && !locks.has(id)))
    if (!set.size) return toast('Unlock this card to delete it.')
    const expanded = withShots(board.cards, [...set])
    if (board.cards.some((c) => expanded.has(c.id) && isLocked(c, locks)))
      return toast('Unlock all storyboard shots before deleting the scene.')
    commit(erase(board, [...expanded]))
    if (expanded.size > set.size) toast('Scene and shots removed. Use Undo to restore them.')
    clearUI()
  }
  function duplicate(ids = picked) {
    const selected = withShots(board.cards, [...members(board.cards, ids)]),
      part = remap(
        board.cards.filter((c) => selected.has(c.id)),
        board.edges,
        35,
        35,
        true,
      )
    commit({
      ...board,
      cards: fitAncestors(
        board.cards.concat(part.cards),
        part.cards.map((c) => c.id),
      ),
      edges: board.edges.concat(part.edges),
    })
    select(
      (view === 'canvas' ? storyboardView(part.cards, part.edges).cards : part.cards).map((c) => c.id),
    )
    edit('')
    setFocus(null)
  }
  function drawLink(from: string, to: string, route: Route) {
    if (!index.has(from) || !index.has(to) || from === to) return
    if (board.edges.some((e) => e.from === from && e.to === to)) {
      toast('Already connected.')
      return
    }
    commit({
      ...board,
      edges: [...board.edges, { id: uid(), from, to, [view === 'map' ? 'mapRoute' : 'route']: route }],
    })
    clearUI()
  }
  function reroute(e: ViewEdge, r?: Route) {
    if (e.guide) {
      const target = index.get(e.to)
      if (target) change(e.to, { meta: { ...target.meta, ['guide' + e.guide]: r } })
    } else {
      const map = view === 'map'
      const edges = board.edges.map((old) =>
        old.id !== e.id
          ? old
          : map
            ? { ...old, mapRoute: r }
            : { ...old, route: r, ...(!r ? { c1: undefined, c2: undefined } : {}) },
      )
      commit({ ...board, edges })
    }
    show(null)
  }
  function quick(k: string, { ids, card: c, at }: MenuState) {
    switch (k) {
      case 'Undo':
        return undo(false)
      case 'Redo':
        return undo(true)
      case 'New page':
        return goModal('newPage')
      case 'Save design reference': return saveDesign(board)
      case 'Manage pages':
        return goModal('pages')
      case 'Clear page':
      case 'Delete page':
        goModal('pages')
        pageMenu({ id: board.id, op: k === 'Delete page' ? 'delete' : 'clear' })
        return
      case 'Add note':
        return add('note', at)
      case 'Add task':
        return add('task', at)
      case 'New scene':
        return add('scene', at)
      case 'Upload media':
        return picker('media')
      case 'Duplicate':
        return duplicate(ids)
      case 'Delete':
        return remove(ids)
      case 'Style':
        return goModal('appearance')
      case 'Group selection':
        return makeGroup()
      case 'Ask AI':
        setMode('chat')
        expand(true)
        requestAnimationFrame(() => command.current?.focus())
        return
      case 'Reset position':
      case 'Reset map layout': {
        const all = k === 'Reset map layout'
        commit({
          ...board,
          cards: board.cards.map((n) =>
            (all || ids.includes(n.id)) && !isLocked(n, locks)
              ? {
                  ...n,
                  meta: {
                    ...n.meta,
                    mapOffset: undefined,
                    ...(all
                      ? { guideGroup: undefined, guideParent: undefined, guideSource: undefined }
                      : {}),
                  },
                }
              : n,
          ),
          edges: all ? board.edges.map((e) => ({ ...e, mapRoute: undefined })) : board.edges,
        })
        if (all) requestAnimationFrame(() => cam.current?.fit())
        return
      }
      default:
        if (c) action(k, c.id)
    }
  }
  function connect(id: string) {
    if (!source) {
      setSource(id)
      setTool('link')
      select([id])
      toast('Choose the card to connect to.')
      return
    }
    if (source === id) {
      setSource('')
      setTool('select')
      return
    }
    if (!index.has(source) || board.edges.some((e) => e.from === source && e.to === id))
      return toast('Already connected.')
    commit({ ...board, edges: board.edges.concat({ id: uid(), from: source, to: id }) })
    clearUI()
  }
  const edgeEdit = useCallback((e: Edge) => {
    setLine(e)
    setForm(e.label || '')
    show('edge')
  }, [])
  function alterEdge(l: Edge, remove = false) {
    l = board.edges.find((e) => e.id === l.id) || l
    const real = board.edges.some((e) => e.id === l.id)
    commit({
      ...board,
      edges: real
        ? board.edges.flatMap((e) => (e.id === l.id ? (remove ? [] : [{ ...e, label: form }]) : [e]))
        : remove
          ? board.edges
          : [...board.edges, { ...l, id: uid(), label: form }],
      cards: board.cards.map((c) =>
        remove && c.id === l.to && c.parentId === l.from ? { ...c, parentId: undefined } : c,
      ),
    })
    show(null)
  }
  function reparent(id: string, parentId: string) {
    if (locks.has(id)) return toast(lockedByGroup(locks.get(id)!))
    const old = index.get(id)?.parentId
    if (
      parentId &&
      index.get(id)?.kind === 'shot' &&
      index.get(parentId)?.kind === 'scene' &&
      isLocked(index.get(parentId)!, locks)
    )
      return toast('Unlock the storyboard first.')
    if (old === parentId) return
    const shot = index.get(id)
    const previous = old ? index.get(old) : undefined
    const detached =
      shot?.kind === 'shot' && previous?.kind === 'scene' && index.get(parentId)?.kind !== 'scene'
        ? openPosition(stageCards.cards, { ...shot, x: previous.x + previous.w + 38, y: previous.y })
        : undefined
    const edges = board.edges.filter((e) => !(e.from === old && e.to === id))
    if (
      parentId &&
      !(index.get(id)?.kind === 'shot' && index.get(parentId)?.kind === 'scene') &&
      !edges.some((e) => e.from === parentId && e.to === id)
    )
      edges.push({ id: uid(), from: parentId, to: id })
    commit({
      ...board,
      cards: board.cards.map((c) =>
        c.id === id
          ? { ...c, ...detached, parentId: parentId || undefined }
          : c.id === parentId
            ? { ...c, collapsed: false }
            : c,
      ),
      edges,
    })
  }
  function action(k: string, id: string) {
    if (k === 'Copy research chart') {
      const c = index.get(id),
        props = c && chartFromFrame(c)
      if (props) return add('chart', undefined, id, props)
      return toast('This graphic has no chart data.')
    }
    if (k === 'Chart data') return add('chart', undefined, id)
    if (
      k.startsWith('Apply swatch ') ||
      k.startsWith('Color selection ') ||
      k === 'Image shot' ||
      k.startsWith('Chart shot ')
    ) {
      const c = board.cards.find((n) => n.id === id)
      if (!c) return
      const wired = creativeLinks(c, board)
      if (k.startsWith('Apply') || k.startsWith('Color')) {
        const color = k.slice(-7)
        const targets = k.startsWith('Apply')
          ? wired
          : board.cards.filter((x) => Array.isArray(c.meta?.targets) && c.meta.targets.includes(x.id))
        const list = targets.filter((x) => !isLocked(x, locks))
        if (!list.length) return toast('Choose or connect unlocked cards first.')
        patch(new Map(list.map((t) => [t.id, { color }])))
        return
      }
      const scene = wired.find((t) => t.kind === 'scene' && !isLocked(t, locks))
      if (!scene) return toast('Connect an unlocked scene first.')
      const isChart = k.startsWith('Chart')
      const shot = {
        ...newShot(scene),
        title: titleOf(c),
        assetId: isChart ? k.slice(11) : c.assetId,
        url: isChart ? undefined : c.url,
        mediaType: 'image' as const,
        meta: { duration: 5, provenance: isChart ? 'Chart' : c.meta?.provenance },
      }
      commit({ ...board, cards: [...board.cards, shot] })
      toast('Added a shot to ' + titleOf(scene))
      return
    }
    if (k === 'Refresh quotes' || k === 'Open in Transcriber') {
      const c = index.get(id)
      if (c) connectReader(false, c, k === 'Refresh quotes' ? 'refresh' : 'jump')
      return
    }
    if (k === 'Style') {
      select([id])
      goModal('appearance')
      return
    }
    const current = index.get(id)
    if (
      current &&
      isLocked(current, locks) &&
      ['Fit group', 'Fold', 'Ungroup', 'Capture', 'Add child', 'Add shot'].includes(k)
    )
      return toast(locks.has(id) ? lockedByGroup(locks.get(id)!) : 'Unlock the card first.')
    if (k === 'Edit shot' && current) return shotEditor(current)
    if (k === 'Attach shot') return picker('one', id)
    if (k === 'Another' && current) {
      const parent =
        current.parentId && current.kind === 'shot' && index.get(current.parentId)?.kind === 'scene'
          ? current.parentId
          : undefined
      return add(current.kind, undefined, parent)
    }
    if ((k === 'Make clip' || k === 'Make quote') && current) {
      const kind = k === 'Make clip' ? 'clip' : 'quote'
      const src = bref.current.cards.find((n) => n.id === id)!
      return add(kind, undefined, id, {
        ...borrowedMedia(card({ kind }), src),
        start: src.start,
        end: src.end,
      })
    }
    if (k === 'Play') return open(id)
    if (k === 'Add shot') return add('shot', undefined, id)
    if (k === 'Parent' && active) return reparent(active.id, id)
    if (k === 'Reveal' && current) {
      if (current.kind === 'shot' && current.parentId && index.get(current.parentId)?.kind === 'scene') {
        switchView('canvas')
        shotEditor(current)
        focusCards([current.parentId])
        return
      }
      if (
        current.mediaType === 'pdf' &&
        active?.meta?.sourceId === current.id &&
        typeof active.meta.page === 'number'
      ) {
        requestPage({ id, page: active.meta.page, complete: () => requestPage(undefined) })
      }

      const parents = new Set<string>()
      let pid = current.groupId
      while (pid && !parents.has(pid)) {
        parents.add(pid)
        pid = index.get(pid)?.groupId
      }
      if (board.cards.some((c) => parents.has(c.id) && c.meta?.folded))
        commit({
          ...board,
          cards: board.cards.map((c) =>
            parents.has(c.id) ? { ...c, meta: { ...c.meta, folded: false } } : c,
          ),
        })
      switchView('canvas')
      select([id])
      edit(id)
      focusCards([id])
      return
    }
    if (['Support', 'Contradict', 'Unlink evidence'].includes(k) && active) {
      const other = (e: Edge) =>
        ((e.from === active.id && e.to === id) || (e.from === id && e.to === active.id)) &&
        /^(supports|contradicts)$/i.test(e.label || '')
      const edges = board.edges.filter((e) => !other(e))
      if (k !== 'Unlink evidence' && current && id !== active.id)
        edges.push({
          id: uid(),
          from: id,
          to: active.id,
          label: k === 'Support' ? 'Supports' : 'Contradicts',
        })
      return commit({ ...board, edges })
    }
    if (k === 'Fold' && current && !current.locked) {
      select([id])
      change(id, { meta: { ...current.meta, folded: !current.meta?.folded } })
      return
    }
    if (k === 'Ungroup') return ungroup([id])
    if (k === 'Fit group') {
      commit({ ...board, cards: fitAncestors(fitFrame(board.cards, id, true), [id]) })
      focusCards([id])
      return
    }
    if (k === 'Ask group' || k === 'Summarise') {
      const ids = members(board.cards, [id])
      edit('')
      select([...ids])
      choose('Summarise these cards into a mind map with source links and open questions.')
      if (!model) toast('Select a model in Settings to summarise this material.')
      return
    }
    if (['Join', 'Detach', 'Capture', 'Move into'].includes(k) && active) {
      const ids =
        k === 'Capture'
          ? captureTargets(board.cards, active).map((n) => n.id)
          : [k === 'Move into' ? active.id : id]
      const destination = k === 'Detach' ? '' : k === 'Move into' ? id : active.id
      const cards = reassign(board.cards, ids, destination)
      if (cards === board.cards) return toast('Choose an unlocked group outside the current branch.')
      commit({ ...board, cards })
      if (destination) focusCards([destination])
      return
    }
    if (k === 'Edit') edit(id)
    if (k === 'Delete') remove([id])
    if (k === 'Duplicate') duplicate([id])
    if (k === 'Add child') add('note', undefined, id)
    if (k === 'Connect') {
      if (!activeView) switchView('canvas')
      edit('')
      connect(id)
    }
    if (k === 'Lock' || k === 'Unlock') change(id, { locked: k === 'Lock' })
  }
  function open(id: string, order?: string[]) {
    const ids = order || (mapData?.cards || shown).filter(hasAsset).map((c) => c.id)
    setPlaylist(ids.includes(id) ? ids : [id])
    if (index.get(id)?.mediaType) {
      lightbox(id)
      show('media')
    } else {
      select([id])
      edit(id)
    }
  }
  function openBoards() {
    if (room.current) return setSharing(true)
    if (busy || fileBusy || mutating.current) return
    const next = structuredClone(live.current)
    remember(next, bref.current, liveView.current)
    setLibrary(next)
    goModal('boards')
  }
  function picker(mode: 'json' | 'media' | 'one' | 'step', id = '') {
    const el = input.current!
    el.value = ''
    el.multiple = mode === 'media'
    attach.current = id
    importStep.current = mode === 'step'
    const kind = id ? index.get(id)?.kind : undefined
    el.accept =
      kind && isMedia(kind)
        ? kind === 'pdf'
          ? 'application/pdf,.pdf'
          : kind + '/*'
        : mode === 'json' || mode === 'step'
          ? '.json,application/json'
          : 'image/*,video/*,audio/*,application/pdf'
    el.click()
  }
  function preview(raw: any, name: string) {
    const pack = parseProject(raw)
    stageProject(pack)
    setAsPage(false)
    if (pack) {
      if (importStep.current) throw Error('Choose the requested workflow input file.')
      stage(undefined)
      show('import')
      return
    }
    const r = parse(raw, name)
    if (importStep.current) {
      const app = board.flow?.input
      if (!app || !r.source.toLowerCase().includes(app === 'firstcut' ? 'first cut' : 'transcriber'))
        throw Error('Please choose the requested project type.')
    }
    stage(r)
    setAppend(importStep.current)
    setIv(
      r.source === 'First Cut'
        ? 'mood'
        : r.source.toLowerCase().includes('transcriber')
          ? 'table'
          : 'canvas',
    )
    show('import')
  }
  async function files(list: File[], position?: Point) {
    if (!list.length) return
    loading(true)
    try {
      const json = list.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json')
      if (json) {
        if (list.length !== 1) throw Error('Import one project at a time.')
        preview(JSON.parse((await json.text()).replace(/^\uFEFF/, '')), json.name)
        return
      }
      const targetId = attach.current,
        original = bref.current
      const target = targetId ? original.cards.find((n) => n.id === targetId) : undefined
      const pos = position || (view === 'canvas' ? cam.current?.center() : undefined) || blank(),
        items: Card[] = [],
        rowHeight = Math.max(...list.map((f) => sizeFor(fileKind(f) || 'audio').h)) + 36
      for (const f of list) {
        const type = fileKind(f)
        if (!type) throw Error('Use images, audio, video, PDFs or project JSON.')
        if (target && isMedia(target.kind) && type !== target.kind)
          throw Error('Choose a ' + label(target.kind) + ' file for this card.')
        const [assetId, stats] = await Promise.all([stash(f), measureFile(f, type)])
        const a = items.length,
          dimensions = sizeFor(type)
        items.push(
          card({
            kind: type,
            title: f.name,
            assetId,
            mediaType: type,
            meta: { ...stats, assetName: f.name },
            x: pos.x - dimensions.w / 2 + (a % 3) * 396,
            y: pos.y - dimensions.h / 2 + Math.floor(a / 3) * rowHeight,
            ...dimensions,
          }),
        )
      }
      const b = bref.current
      if (b.id !== original.id)
        throw Error('The board changed while reading media. Return to the original board and try again.')
      if (targetId) {
        const current = b.cards.find((n) => n.id === targetId)
        if (!current || current.locked || current.kind !== target?.kind)
          throw Error('The original card changed. Please choose it again.')
        const fields = attachedFields(current, items[0])
        if (current.kind === 'shot')
          fields.meta = { ...fields.meta, duration: current.meta?.duration || 5 }
        change(targetId, fields)
      } else {
        if (position) for (const item of items) item.groupId = dropTarget(b.cards, item, new Set())
        else {
          const extent = bounds(items),
            free = openPosition(b.cards, { ...items[0], ...extent })
          for (const item of items) {
            item.x += free.x - extent.x
            item.y += free.y - extent.y
          }
        }
        commit({
          ...b,
          cards: fitAncestors(
            [...b.cards, ...items],
            items.map((n) => n.id),
          ),
        })
        clearUI()
        if (view === 'map') mapModel.update({ mode: 'all', context: true })
        switchView(inCollection || view === 'map' ? view : 'canvas')
        const ids = items.map((n) => n.id)
        select(ids)
        focusCards(ids)
      }
    } catch (e) {
      fail(e)
    } finally {
      loading(false)
      attach.current = ''
    }
  }
  async function doImport() {
    if (!parsed) return
    loading(true)
    try {
      const r = { ...parsed, cards: await importAssets(parsed.cards) }
      const next = combine(board, r, append)
      if (append) {
        const incoming = next.cards.slice(board.cards.length)
        if (importStep.current) {
          commit(advance(next, incoming))
          clearUI()
          switchView('flow')
        } else {
          commit(next)
          clearUI()
          switchView(iv)
          if (iv === 'canvas' || iv === 'map') focusCards(incoming.map((c) => c.id))
        }
      } else if (asPage) await transact({ type: 'newPage', name: r.title, view: iv, seed: next })
      else await addProject(next, iv)
      toast(r.cards.length + ' cards imported from ' + r.source)
      stage(undefined)
    } catch (e) {
      fail(e)
    } finally {
      loading(false)
      importStep.current = false
    }
  }

  function exportPreview(k: Output, ids: string[], step = false) {
    const full = withShots(board.cards, ids)
    const valid =
      k === 'firstcut' && full.size > ids.length
        ? board.cards.filter((c) => full.has(c.id)).map((c) => c.id)
        : ids.filter((id) => index.has(id))
    if (!valid.length) return toast('No cards to export.')
    setHandoff(k)
    setIds(valid)
    pendingStep(step)
    show('handoff')
  }
  async function fullProject() {
    if (!project) return
    const catalog = structuredClone(live.current)
    remember(catalog, bref.current, liveView.current)
    loading(true)
    try {
      const backup = await exportProject(currentProject(catalog), reading, portable)
      download(project.name + '.blankspace.json', JSON.stringify(backup))
      show(null)
      toast('Project download requested')
    } catch (e) {
      fail(e)
    } finally {
      loading(false)
    }
  }
  async function openBackup() {
    if (!bundle) return
    loading(true)
    try {
      const pages = await restoreFiles(bundle, importAssets)
      await transact({ type: 'importProject', name: bundle.title, pages, active: bundle.active }, pages)
      stageProject(undefined)
      toast(
        'Restored ' + pages.length + ' ' + (pages.length === 1 ? 'page' : 'pages') + ' as a new project',
      )
    } catch (e) {
      fail(e)
    } finally {
      loading(false)
    }
  }
  async function finishExport(k: Output | 'project', ids: string[] = [], step = false) {
    loading(true)
    try {
      await send(
        { ...board, title: project ? project.name + ' - ' + currentPage(project).name : board.title },
        k,
        ids.map((id) => index.get(id)!).filter(Boolean),
      )
      if (step) commit(advance(board))
      toast('Download requested')
      show(null)
    } catch (e) {
      fail(e)
    } finally {
      loading(false)
    }
  }
  function choose(s: string) {
    setMode('workflow')
    compose(s)
    expand(true)
    requestAnimationFrame(() => command.current?.focus())
  }
  async function plan(confirmed = false) {
    const value = prompt.trim()
    if (!value) {
      choose('')
      return
    }
    if (busy) return
    if (storyIntent(value)) return startAssembly(value)
    const sourceApp = inputKind(value)
    const deferred = !!(sourceApp && model)
    if (model && !confirmed && !deferred) {
      show('confirmAI')
      return
    }
    show(null)
    working(true)
    const rev = board
    try {
      const plan = model && !deferred ? await requestPlan(value, context) : localPlan(value)
      if (deferred) plan.notes = []
      if (rev !== bref.current) throw Error('This board changed. Review your selection and try again.')
      const flow: Flow = {
        prompt: value,
        plan,
        provider: model ? ai : 'Local rules',
        analyze: deferred,
        input: sourceApp,
        inputIds: sourceApp ? [] : chosen.map((c) => c.id),
        log: [],
        step: 0,
        ids: [],
      }
      commit({ ...board, flow })
      switchView('flow')
      compose('')
    } catch (e) {
      fail(e)
    } finally {
      working(false)
    }
  }
  const context = (modal === 'analyze' ? analysisCards(board) : modal === 'confirmAI' ? chosen : []).map(
    (c) => ({
      ...c,
      body: [
        c.body,
        c.translation && 'Translation — ' + c.translation,
        c.kind === 'timeline' ? timelineSummary(c) : nodeSummary(c),
      ]
        .filter(Boolean)
        .join('\n'),
    }),
  )
  async function analyze() {
    if (!ai || busy || !board.flow) return
    working(true)
    show(null)
    try {
      const result = await requestPlan(board.flow.prompt, context)
      if (board !== bref.current) throw Error('The board changed. Check the cards and try again.')
      commit(applyAnalysis(board, result, ai))
      switchView('flow')
      toast('AI plan ready. Review the proposed steps.')
    } catch (e) {
      fail(e)
    } finally {
      working(false)
    }
  }
  function run() {
    const f = board.flow!
    const step = steps(f)[f.step]
    if (step === 'analyze') {
      if (!ai) {
        goModal('settings')
        return
      }
      if (!busy) show('analyze')
      return
    }
    if (Object.hasOwn(outputName, step)) {
      exportPreview(step as Output, f.ids, true)
      return
    }
    try {
      const next = advance(board)
      commit(next)
      if (step === 'view') {
        switchView(f.plan.view, f.ids)
        select([])
      }
    } catch (e) {
      fail(e)
    }
  }
  function tc(k: keyof typeof toolIcons) {
    setSource('')
    edit('')
    setTool('select')
    if (k === 'media') picker('media')
    else if (k === 'add') show('add')
    else if (k === 'text') add('note', undefined, undefined, { color: '#ffffff' })
    else if (k === 'note' || k === 'task') add(k)
    else {
      setTool(k)
      if (k === 'link') {
        if (picked.length === 1) setSource(picked[0])
        toast(picked.length === 1 ? 'Choose a destination card' : 'Choose two cards to connect')
      }
    }
  }
  function goModal(k: Modal) {
    pageMenu(undefined)
    expand(false)
    setForm('')
    if (k === 'import') {
      stageProject(undefined)
      setAsPage(false)
      stage(undefined)
      importStep.current = false
    }
    show(k)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (sharing) {
        if (e.key === 'Escape') setSharing(false)
        return
      }
      if (e.defaultPrevented || mutating.current || fileBusy) return
      if (e.key === 'Escape') {
        if (modal) show(null)
        else if (inspect) edit('')
        else clearUI()
        return
      }
      if (['Enter', ' '].includes(e.key) && (e.target as HTMLElement).closest('button,summary,a')) return
      if (
        modal === 'media' &&
        playlist.length > 1 &&
        ['ArrowLeft', 'ArrowRight'].includes(e.key) &&
        !(e.target as HTMLElement).closest('input,video,audio,.bs-scroll,.bs-fullimage')
      ) {
        e.preventDefault()
        lightbox(
          playlist[
            (playlist.indexOf(media) + (e.key === 'ArrowLeft' ? -1 : 1) + playlist.length) %
              playlist.length
          ],
        )
        return
      }
      if (modal || e.isComposing || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName))
        return
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase()
      if (mod && k === 'g') {
        e.preventDefault()
        if (e.shiftKey) ungroup(picked)
        else makeGroup()
        return
      }
      if (mod && k === 's') {
        e.preventDefault()
        void save(board)
        return
      }
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault()
        undo(k === 'y' || e.shiftKey)
        return
      }
      if (mod && k === 'a') {
        e.preventDefault()
        select((mapData?.cards || stageCards.cards).map((n) => n.id))
        return
      }
      if (mod && k === 'd') {
        e.preventDefault()
        duplicate()
        return
      }
      if (mod && k === 'k') {
        e.preventDefault()
        expand(true)
        requestAnimationFrame(() => command.current?.focus())
        return
      }
      if (mod) return
      if (k === 'delete' || k === 'backspace') {
        e.preventDefault()
        if (picked.length) remove()
      }
      if (k === 'enter' && picked.length === 1) {
        e.preventDefault()
        if (view === 'map') add('note', undefined, index.get(picked[0])?.parentId)
        else edit(picked[0])
      }
      if (k === 'tab' && view === 'map' && picked.length === 1) {
        e.preventDefault()
        add('note', undefined, picked[0])
      }
      if (k === 'f') cam.current?.fit(picked)
      if (activeView && ['v', 'h', 'n', 't', 'c'].includes(k))
        tc(({ v: 'select', h: 'pan', n: 'note', t: 'text', c: 'link' } as const)[k as 'v'])
    }
    const paste = (e: ClipboardEvent) => {
      if (
        sharing ||
        modal ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) ||
        !e.clipboardData
      )
        return
      if (e.clipboardData.files.length) {
        attach.current =
          active?.kind === 'image' &&
          e.clipboardData.files.length === 1 &&
          e.clipboardData.files[0].type.startsWith('image/')
            ? active.id
            : ''
        void files(Array.from(e.clipboardData.files))
        return
      }
      const t = e.clipboardData.getData('text/plain').trim()
      if (t) {
        const kind = suggestKind(t)
        add(kind, undefined, undefined, initialContent(kind, t), true)
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
    }
  })
  const track = playlist.indexOf(media)
  function showConnections(id: string) {
    clearUI()
    switchView('map')
    mapModel.update(mapModel.choice, id)
    select([id])
  }
  function fromPDF(id: string, body: string, page: number) {
    const src = index.get(id)
    if (src) add('quote', undefined, id, documentQuote(src, body, page), true)
  }
  const handoffCards = handoffIds.map((id) => index.get(id)).filter(Boolean) as Card[]
  if (!ready || !project) return <div className="loader">Opening BlankSpace…</div>
  return (
    <main
      className={dark ? 'night' : ''}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          hover(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) hover(false)
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        hover(false)
        importStep.current = false
        const filesDropped = Array.from(e.dataTransfer.files)
        const onPanel =
          active &&
          !isLocked(active, locks) &&
          filesDropped.length === 1 &&
          !!fileKind(filesDropped[0]) &&
          (e.target as HTMLElement).closest('.inspector')
        attach.current = onPanel ? active!.id : ''
        void files(
          filesDropped,
          onPanel || view !== 'canvas' ? undefined : cam.current?.world(e.clientX, e.clientY),
        )
      }}
    >
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => void files(Array.from(e.target.files || []))}
      />
      <header className="top">
        <button className="brand" title="Project library" onClick={openBoards}>
          <span className="brandIcon">
            <i />
            <i />
          </span>
          <strong>BlankSpace</strong>
        </button>
        <i className="divider" />
        <button className="boardName" onClick={openBoards} title="Browse projects and templates">
          <Folder size={17} />
          <span>{project.name}</span>
          <ChevronDown size={15} />
        </button>
        <div className="inline toolsHist">
          <i className="divider" />
          <button
            title="Undo (Ctrl Z)"
            disabled={room.current ? !room.current.page.undo.canUndo() : !history.current.length}
            onClick={() => undo()}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={room.current ? !room.current.page.undo.canRedo() : !future.current.length}
            onClick={() => undo(true)}
          >
            <Redo2 />
          </button>
        </div>
        <span className={'saveState ' + (status.includes('save') ? 'warning' : '')} title={status}>
          <CheckCheck size={16} />
          {status}
        </span>
        <div className="stretch" />
        {guest && !room.current && !invite(location.hash) ? (
          <button
            className="liveButton"
            onClick={() =>
              window.open(location.origin + location.pathname, '_blank', 'noopener,noreferrer')
            }
          >
            Open library
          </button>
        ) : (
          <LiveButton
            room={session}
            disabled={switching || busy || fileBusy}
            open={() => {
              clearUI()
              setSharing(true)
            }}
          />
        )}
        <button className="settings" title="Settings" onClick={() => goModal('settings')}>
          <Settings2 />
        </button>
        <button className="control importBtn" title="Import project" onClick={() => goModal('import')}>
          <Upload />
          <span>Import</span>
        </button>
        <button className="primary exportBtn" title="Export project" onClick={() => goModal('export')}>
          <Download />
          <span>Export</span>
        </button>
      </header>
      <PageStrip
        project={project}
        view={view}
        disabled={fileBusy || busy || switching || !!room.current}
        open={(id) => void transact({ type: 'selectPage', id }).catch(fail)}
        newPage={() => goModal('newPage')}
        context={(id) => {
          goModal('pages')
          pageMenu({ id })
        }}
        manage={() => goModal('pages')}
        settings={() => goModal('settings')}
      />
      {transientStorage() && (
        <div className="sessionWarning">Temporary library · Export before closing</div>
      )}
      <div
        className="stage"
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest('.ask')) expand(false)
        }}
      >
        <nav className="views dock">
          {tabs.map(([v, I]) => (
            <button
              title={viewName[v]}
              key={v}
              className={v === view ? 'active' : ''}
              onClick={() => switchView(v)}
            >
              <I />
              <span>{viewName[v]}</span>
            </button>
          ))}
        </nav>
        <OpenResearchPage.Provider
          value={(c) => {
            if (c.meta?.inlineScene) {
              const text = bref.current.cards.find(
                (t) => t.meta?.inlineScript && t.groupId === c.groupId,
              )
              return focusCards(text ? [text.id] : c.groupId ? [c.groupId] : [c.id])
            }
            const dest =
              project.pages.find((p) => p.id === c.meta?.destinationId) ||
              project.pages.find((p) => p.name === c.meta?.destination)
            if (!dest) return toast('Notes page unavailable. Check the project pages.')
            void transact({ type: 'selectPage', id: dest.id })
              .then(() => {
                const match = bref.current.cards.find(
                  (n) => n.meta?.researchDraft && n.meta.researchChapter === c.meta?.researchChapter,
                )
                if (match?.groupId) focusCards([match.groupId])
              })
              .catch(fail)
          }}
        >
          {view === 'canvas' && (
            <ResearchJump
              cards={stageCards.cards}
              go={focusCards}
              read={(id) =>
                project.pages.some((p) => p.id === id) ? reading(id) : Promise.resolve(undefined)
              }
            />
          )}
          {activeView ? (
            <PDFJump.Provider value={pdfRequest}>
              <Surface
                ref={cam}
                presence={
                  session?.state === 'Live'
                    ? {
                        people: session.peers.map((p) => (p.id === session.id ? { ...p, id: '' } : p)),
                        move: (pt) => room.current?.point(view, picked[0] || '', pt),
                      }
                    : undefined
                }
                key={board.id + view + (focus ? 'scope' : 'all')}
                cards={view === 'map' ? shown : stageCards.cards}
                scenes={stageCards.scenes}
                activeShot={active?.kind === 'shot' ? active.id : undefined}
                reorder={(id, to) => commit(moveShot(board, id, to))}
                allCards={board.cards}
                cameraKey={surfaceKey}
                locks={locks}
                mapLayout={mapData}
                edges={view === 'map' ? board.edges : stageCards.edges}
                tool={tool}
                map={view === 'map'}
                selected={picked}
                select={(ids) => {
                  select(ids)
                  edit('')
                }}
                edit={(id) => {
                  select([id])
                  edit(id)
                }}
                change={change}
                open={open}
                drawLink={drawLink}
                route={reroute}
                menu={quick}
                commit={(m, resize) =>
                  view === 'map' ? patch(m) : commit(canvasPatch(board, m, resize, stageCards.cards))
                }
                quote={fromPDF}
                link={connect}
                edge={edgeEdit}
                action={action}
                empty={(pos) => add('note', pos)}
              />
            </PDFJump.Provider>
          ) : view === 'flow' ? (
            <FlowPanel
              assembly={() => startAssembly(prompt)}
              board={board}
              choose={choose}
              update={(flow) => commit({ ...board, flow })}
              run={run}
              result={() => switchView(board.flow!.plan.view, board.flow!.ids)}
              connect={connectReader}
              pick={() => picker('step')}
              sel={picked}
            />
          ) : (
            <Collections
              edges={board.edges}
              key={board.id + view}
              boardId={board.id}
              view={view}
              cards={shown}
              all={board.cards}
              select={select}
              selected={picked}
              edit={edit}
              change={change}
              locks={locks}
              upload={() => picker('media')}
              add={() => tc('add')}
              open={open}
            />
          )}
        </OpenResearchPage.Provider>
        {activeView && (
          <div className="paletteTools dock">
            {(Object.keys(toolIcons) as Array<keyof typeof toolIcons>).map((k) => {
              const I = toolIcons[k]
              return (
                <React.Fragment key={k}>
                  {['note', 'add'].includes(k) && <i />}
                  <button
                    aria-label={toolNames[k]}
                    title={toolNames[k]}
                    className={tool === k ? 'active' : ''}
                    onClick={() => tc(k)}
                  >
                    <I />
                  </button>
                </React.Fragment>
              )
            })}
          </div>
        )}
        {mapData && !focus && <MapTools model={mapModel} picked={picked} clear={clearUI} />}
        {mapData && shown.length > 0 && !mapData.cards.length && (
          <div className="empty">
            <h2>No matching cards</h2>
            <p>Choose another file type or add material to this board.</p>
            <div className="inline">
              <button
                className="control"
                onClick={() => {
                  clearUI()
                  mapModel.update({ mode: 'all', context: true })
                }}
              >
                All cards
              </button>
              <button className="primary" onClick={() => picker('media')}>
                Upload files
              </button>
            </div>
          </div>
        )}
        {activeView && !shown.length && (
          <div className="empty">
            <span className="brandIcon">
              <i />
              <i />
            </span>
            <h2>Where does the story start?</h2>
            <p>Double-click to write, drop files here or open a project.</p>
            <div className="inline">
              <button className="primary" onClick={() => goModal('import')}>
                Import project
              </button>
              <button className="control" onClick={() => goModal('templates')}>
                Templates
              </button>
            </div>
          </div>
        )}
        {view !== 'flow' && (focus || picked.length > 1) && !active && (
          <div className="scope dock">
            {focus ? (
              <>
                <button onClick={() => switchView('flow')}>
                  <Workflow /> Back to workflow
                </button>
                <button onClick={() => setFocus(null)}>Show all</button>
              </>
            ) : (
              <>
                <span>{picked.length} selected</span>
                <button title="Style selection" onClick={() => goModal('appearance')}>
                  <Palette />
                </button>
                <button title="Group selection" onClick={() => makeGroup()}>
                  <Layers /> Group
                </button>
                <button onClick={() => duplicate()} title="Duplicate selection">
                  <Copy />
                </button>
                <button title="Delete selection" onClick={() => remove()}>
                  <Trash2 />
                </button>
                <button title="Deselect" onClick={() => select([])}>
                  <X />
                </button>
              </>
            )}
          </div>
        )}
        <aside className="bottomLeft">
          {activeView ? (
            <>
              <button className="dock" title="Project library" onClick={openBoards}>
                <PanelLeft />
              </button>
              <button title="Keyboard shortcuts" onClick={() => show('help')}>
                <CircleHelp />
              </button>
            </>
          ) : null}
        </aside>
        <ResearchDock
          complete={(before,after)=>{
            if(bref.current!==before||live.current.activeProject!==project.id)throw Error('This page changed. Close and review again to protect your edits.')
            if(room.current&&(room.current.info.state==='Starting'||!room.current.info.url))throw Error('Wait for the shared page to connect.')
            commit(after)
            expand(false)
            switchView('canvas')
            focusCards([])
            toast('Applied selected changes. Undo restores the previous version.')
          }}
          sample={() => {
            importStep.current = false
            expand(false)
            preview(structuredClone(singaporeStory), 'Singapore story')
          }}
          attachPhotos={(q, links) => {
            if (bref.current.id !== board.id || live.current.activeProject !== project.id)
              throw Error('Reopen this page before adding images.')
            const result = addPhotos(bref.current, q, links, chosen[0]?.id)
            commit(result.board)
            expand(false)
            switchView('canvas')
            focusCards([result.id])
          }}
          assembly={startAssembly}
          key={project.id}
          project={project}
          board={board}
          chosen={chosen}
          build={async (boards, options) => {
            if (live.current.activeProject !== project.id || bref.current.id !== board.id)
              throw Error('The page changed. Reopen the saved reply.')
            await transact({ type: 'researchPages', boards, ...options })
            if (options.useStarter) focusCards([])
            expand(false)
            toast(
              'Added ' +
                boards.length +
                ' research ' +
                (boards.length === 1 ? 'page' : 'pages') +
                '. Review drafts against their sources.',
            )
          }}
          ai={ai}
          expanded={promptOpen}
          expand={expand}
          command={command}
          mode={mode}
          setMode={setMode}
          prompt={prompt}
          compose={compose}
          choose={choose}
          select={select}
          read={reading}
          plan={() => void plan()}
          busy={busy}
          settings={() => show('settings')}
          saveNote={(title, body) =>
            add('note', undefined, undefined, { title, body, w: 345, h: 280 }, true)
          }
        />
        {active && (
          <Inspector
            key={active.id}
            owner={locks.get(active.id)}
            b={board}
            c={active}
            close={() => {
              edit('')
              const container = view === 'canvas' && stageCards.owner.get(active.id)
              if (container) select([container])
            }}
            change={(p, field) => change(active.id, p, field)}
            attach={() => picker('one', active.id)}
            open={() => open(active.id)}
            edge={edgeEdit}
            parent={(pid) => reparent(active.id, pid)}
            action={action}
          />
        )}
      </div>

      {(modal === 'boards' || modal === 'myTemplates') && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (!mutating.current && e.target === e.currentTarget) show(null)
          }}
        >
          <ProjectLibrary
            library={library}
            run={runLibrary}
            close={() => show(null)}
            initialTemplates={modal === 'myTemplates'}
          />
        </div>
      )}
      {modal && modal !== 'boards' && modal !== 'myTemplates' && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !fileBusy && modal !== 'assembly') show(null)
          }}
        >
          <section role="dialog" aria-modal="true" className={'dialog panel ' + modal}>
            <div className="panelTitle">
              <h2>
                {
                  {
                    pages: 'Pages',
                    newPage: 'New page',
                    appearance: 'Card style',
                    assembly: 'Story Assembly',
                    reader: 'Transcriber',
                    import: 'Import project',
                    export: 'Export',
                    settings: 'Workspace settings',
                    media: full ? titleOf(full) : 'Media',
                    clear: 'Clear this page?',
                    edge: 'Connection',
                    add: view === 'canvas' ? 'Add to canvas' : 'Add to ' + viewName[view].toLowerCase(),
                    templates: 'Templates',
                    handoff: 'Review export',
                    help: 'Canvas shortcuts',
                    confirmAI: 'Send to ' + ai + '?',
                    analyze: 'Send to ' + ai + '?',
                  }[modal]
                }
              </h2>
              <button title="Close" onClick={() => show(null)}>
                <X />
              </button>
            </div>
            <div className="dialogBody">
              {modal === 'assembly' && (
                <StoryPanel
                  seed={seedStory}
                  close={() => show(null)}
                  change={(label) => {
                    setAI(label)
                    setModelEnabled(!!label)
                  }}
                />
              )}
              {modal === 'reader' && reader && (
                <BridgePanel
                  reader={reader}
                  board={board}
                  shared={!!room.current}
                  close={() => show(null)}
                  apply={(s, ids, timeline) => {
                    try {
                      if (reader.page !== board.id || bref.current !== board)
                        throw Error('Page changed. Check the selection again.')
                      if (room.current && room.current.info.state !== 'Live')
                        throw Error('Reconnect to the live page first.')
                      const r = applySelection(board, s, reader.request, ids, timeline)
                      if (reader.step) {
                        if (board.flow?.input !== 'transcriber' || board.flow.step !== 0)
                          throw Error('Reopen the workflow and check its input.')
                        commit(advance(r.next, r.quotes))
                        clearUI()
                        switchView('flow')
                      } else {
                        if (r.updated || r.extra.length) commit(r.next)
                        clearUI()
                        if (reader.request.mode === 'read') {
                          switchView('canvas')
                          const target = [...new Set([...r.quotes, ...r.extra].map((c) => c.id))]
                          focusCards(target)
                          select(target)
                        }
                      }
                      toast(
                        r.added +
                          ' added · ' +
                          r.updated +
                          ' refreshed · ' +
                          (r.quotes.length - r.added - r.updated) +
                          ' linked',
                      )
                    } catch (e) {
                      fail(e)
                    }
                  }}
                />
              )}
              {modal === 'appearance' && (
                <Appearance
                  cards={chosen}
                  close={() => show(null)}
                  apply={(changes) => patch(changes)}
                />
              )}
              {(modal === 'pages' || modal === 'newPage') && (
                <Pages
                  library={library}
                  board={board}
                  selected={picked}
                  view={view}
                  initial={modal === 'newPage' ? 'add' : 'list'}
                  run={transact}
                  close={() => show(null)}
                  projects={openBoards}
                  entry={pageEntry}
                />
              )}
              {modal === 'clear' && (
                <>
                  <p>
                    Remove every card, connection and workflow from “{board.title}”? You can undo this
                    while the page stays open.
                  </p>
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button
                      className="danger"
                      onClick={() => {
                        commit({ ...board, cards: [], edges: [], flow: undefined })
                        clearUI()
                        switchView('canvas')
                      }}
                    >
                      Clear page
                    </button>
                  </div>
                </>
              )}
              {modal === 'templates' && (
                <>
                  <button className="control" onClick={() => goModal('myTemplates')}>
                    <Folder />
                    My templates
                  </button>
                  <button className="option" onClick={() => switchBoard(newsroom())}>
                    <LayoutGrid />
                    <span>
                      Newsroom demo
                      <small>Explore all 20 card types, play a video and check a claim</small>
                    </span>
                    <Plus />
                  </button>
                  <button className="option" onClick={() => switchBoard(sample())}>
                    <ImagePlus />
                    <span>
                      Tokyo after dark<small>Documentary concept · AI-generated reference images</small>
                    </span>
                    <Plus />
                  </button>
                  <button className="option" onClick={() => switchBoard(timelineDemo())}>
                    <Layers />
                    <span>
                      Night shift
                      <small>Explore a media timeline with linked notes and grouped shots</small>
                    </span>
                    <Plus />
                  </button>
                  {templates.map(([name, d]) => (
                    <button
                      className="option"
                      key={name}
                      onClick={() => {
                        importStep.current = false
                        preview(d, name)
                      }}
                    >
                      <Layers />
                      <span>
                        {name}
                        <small>Original BlankSpace template</small>
                      </span>
                      <Plus />
                    </button>
                  ))}
                </>
              )}
              {modal === 'import' && bundle && (
                <>
                  <strong>{bundle.title}</strong>
                  <p>
                    Import {bundle.pages.length} {bundle.pages.length === 1 ? 'page' : 'pages'} as a new
                    project. Existing projects stay in your library. Remote links remain external.
                  </p>
                  <div className="pg-list">
                    {bundle.pages.map(({ board: b, view: v }) => (
                      <div key={b.id}>
                        {b.title} · {viewName[v]} · {b.cards.length}{' '}
                        {b.cards.length === 1 ? 'card' : 'cards'}
                      </div>
                    ))}
                  </div>
                  {bundle.warnings.length > 0 && (
                    <small>Imported workflows will require a new review.</small>
                  )}
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button className="primary" disabled={fileBusy} onClick={openBackup}>
                      Import project
                    </button>
                  </div>
                </>
              )}
              {modal === 'import' && !parsed && !bundle && (
                <>
                  <button className="primary" onClick={() => connectReader()}>
                    Connect Transcriber
                  </button>
                  <button className="dropzone" onClick={() => picker('json')}>
                    <FileUp size={32} />
                    <b>Choose a project JSON file</b>
                    <span>or drop one anywhere on the board</span>
                  </button>
                  <p>
                    Files are read in your browser. Choose a layout and review the contents before adding
                    cards.
                  </p>
                  <div className="support">
                    <b>Transcriber</b>
                    <span>Quotes, clips, translations and Story rows</span>
                    <b>First Cut</b>
                    <span>Scenes, ordered shots and embedded images</span>
                    <b>BlankSpace</b>
                    <span>Multi-page projects, V2 pages and original 4.x boards</span>
                  </div>
                  <button className="control" onClick={() => picker('media')}>
                    <Paperclip />
                    Add images, audio, videos or PDFs
                  </button>
                  <details>
                    <summary>Try sample project files</summary>
                    <div className="wrap">
                      <button
                        onClick={() => {
                          importStep.current = false
                          preview(sampleTX, 'Tokyo.transcriber.json')
                        }}
                      >
                        Transcriber demo
                      </button>
                      <button
                        onClick={() => {
                          importStep.current = false
                          preview(sampleFC, 'Tokyo.firstcut.json')
                        }}
                      >
                        First Cut demo
                      </button>
                    </div>
                  </details>
                </>
              )}
              {modal === 'import' && parsed && (
                <>
                  <div className="previewTitle">
                    <FileJson />
                    <div>
                      <strong>{parsed.title}</strong>
                      <small>
                        {parsed.source} · {parsed.cards.length}{' '}
                        {parsed.cards.length === 1 ? 'card' : 'cards'} · {parsed.edges.length}{' '}
                        {parsed.edges.length === 1 ? 'connection' : 'connections'}
                      </small>
                    </div>
                  </div>
                  <div className="counts">{kindsIn(parsed.cards)}</div>
                  {parsed.warnings.length > 0 && (
                    <div className="warn">
                      {parsed.warnings.slice(0, 6).map((s, i) => (
                        <p key={i}>{s}</p>
                      ))}
                      {parsed.warnings.length > 6 && <p>+ {parsed.warnings.length - 6} more notices</p>}
                    </div>
                  )}
                  <small>
                    External links stay linked. Remote image cards may contact their source when shown.
                    Embedded media is saved locally.
                  </small>
                  {importStep.current ? (
                    <p>Add these cards to the current board and continue this workflow?</p>
                  ) : (
                    <>
                      <label>Open as</label>
                      <div className="wrap">
                        {tabs.slice(0, 4).map(([k, I]) => (
                          <button className={iv === k ? 'active' : ''} key={k} onClick={() => setIv(k)}>
                            <I />
                            {viewName[k]}
                          </button>
                        ))}
                      </div>
                      <label>
                        Destination
                        <select
                          value={append ? 'append' : asPage ? 'page' : 'project'}
                          onChange={(e) => {
                            setAppend(e.target.value === 'append')
                            setAsPage(e.target.value === 'page')
                          }}
                        >
                          <option value="project">New project</option>
                          <option value="page">New page in this project</option>
                          <option value="append">Add cards to this page</option>
                        </select>
                      </label>
                    </>
                  )}
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button className="primary" onClick={doImport} disabled={fileBusy}>
                      {append ? 'Add cards' : asPage ? 'Create page' : 'Open as new project'}
                    </button>
                  </div>
                </>
              )}
              {modal === 'export' && (
                <>
                  <button className="option" disabled={fileBusy} onClick={fullProject}>
                    <Folder />
                    <span>
                      BlankSpace project
                      <small>
                        All {project.pages.length} {project.pages.length === 1 ? 'page' : 'pages'},
                        layouts, workflows and local media
                      </small>
                    </span>
                    <Download />
                  </button>
                  <button className="option" disabled={fileBusy} onClick={() => finishExport('project')}>
                    <FileJson />
                    <span>
                      Current page only
                      <small>BlankSpace V2 file with cards, connections and media</small>
                    </span>
                    <Download />
                  </button>
                  <p>
                    {picked.length
                      ? picked.length + ' selected cards'
                      : shown.length + ' cards in this view'}{' '}
                    · Review order before download
                  </p>
                  {(
                    [
                      ['transcriber', 'Offline Story draft with source references'],
                      ['firstcut', 'New storyboard with reference images'],
                      ['csv', 'Bilingual table with group names and one row per timeline event'],
                    ] as const
                  ).map(([k, t]) => (
                    <button
                      className="option"
                      key={k}
                      onClick={() =>
                        exportPreview(
                          k,
                          (picked.length ? chosen : shown).map((n) => n.id),
                        )
                      }
                    >
                      <FileDown />
                      <span>
                        {outputName[k]}
                        <small>{t}</small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
              {modal === 'handoff' && (
                <>
                  <h3>
                    {outputName[handoff]} · {handoffCards.length} cards
                  </h3>
                  {handoff !== 'csv' && (
                    <div className="warn">
                      This creates a new project. Back up your open {outputName[handoff]} project before
                      importing.{' '}
                      {handoff === 'firstcut'
                        ? 'Images and shot prompts only. Generation stays off.'
                        : 'Media must be relinked in Transcriber. Structural headings are skipped.'}
                    </div>
                  )}
                  <div className="handoffList">
                    {handoffCards.slice(0, 300).map((c, i) => (
                      <div key={c.id}>
                        <span>
                          {i + 1}. {titleOf(c)}
                        </span>
                        <button
                          title="Move earlier"
                          disabled={!i}
                          onClick={() => setIds(moveItem(handoffCards, i, -1))}
                        >
                          <ChevronLeft />
                        </button>
                        <button
                          title="Move later"
                          disabled={i === handoffCards.length - 1}
                          onClick={() => setIds(moveItem(handoffCards, i, 1))}
                        >
                          <ChevronRight />
                        </button>
                        <button
                          title="Exclude"
                          onClick={() => setIds(handoffIds.filter((s) => s !== c.id))}
                        >
                          <X />
                        </button>
                      </div>
                    ))}
                    {handoffCards.length > 300 && (
                      <p>
                        Preview shows 300 cards. All {handoffCards.length} are included. Use the Table
                        view to narrow the selection.
                      </p>
                    )}
                  </div>
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button
                      className="primary"
                      disabled={!handoffCards.length || fileBusy}
                      onClick={() => finishExport(handoff, handoffIds, isStep)}
                    >
                      Download {handoff === 'csv' ? 'CSV' : 'JSON'}
                    </button>
                  </div>
                </>
              )}
              {modal === 'media' && full && (
                <>
                  <MediaPreview key={full.id} c={full} quote={fromPDF} />
                  <div className="asset-details">
                    {[assetSummary(full), full.meta?.credit, full.meta?.rights]
                      .filter((v) => typeof v === 'string' && v)
                      .join(' · ')}
                  </div>
                  {full.body && <p>{full.body}</p>}
                  <div className="media-actions">
                    {playlist.length > 1 && track >= 0 && (
                      <div className="sequence">
                        <button
                          aria-label="Previous asset"
                          onClick={() =>
                            lightbox(playlist[(track + playlist.length - 1) % playlist.length])
                          }
                        >
                          <ChevronLeft size={17} />
                        </button>
                        <span>
                          {track + 1} / {playlist.length}
                        </span>
                        <button
                          aria-label="Next asset"
                          onClick={() => lightbox(playlist[(track + 1) % playlist.length])}
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    )}
                    <button
                      className="control"
                      onClick={() => {
                        show(null)
                        select([full.id])
                        edit(full.id)
                      }}
                    >
                      <Pencil size={15} />
                      Details
                    </button>
                    <button className="control" onClick={() => showConnections(full.id)}>
                      <Focus size={16} />
                      Connections
                    </button>
                    {view !== 'canvas' && (
                      <button className="control" onClick={() => action('Reveal', full.id)}>
                        <LayoutGrid size={15} />
                        Canvas
                      </button>
                    )}
                  </div>
                </>
              )}
              {modal === 'edge' && line && (
                <>
                  <p>
                    {index.get(line.from)?.title || 'Card'} · {index.get(line.to)?.title || 'Card'}
                  </p>
                  {(line as ViewEdge).guide ? (
                    <p>Automatic {(line as ViewEdge).guide} link. Drag this wire to adjust its path.</p>
                  ) : (
                    <>
                      <label>
                        Relationship
                        <input
                          autoFocus
                          value={form}
                          onChange={(e) => setForm(e.target.value)}
                          placeholder="Add a label"
                        />
                      </label>
                      <div className="wrap">
                        {['Supports', 'Contradicts', 'Needs checking', 'Reference'].map((v) => (
                          <button key={v} onClick={() => setForm(v)}>
                            {v}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="end">
                    <button className="control" onClick={() => reroute(line)}>
                      Reset bend
                    </button>
                    {!(line as ViewEdge).guide && (
                      <>
                        <button className="dangerText" onClick={() => alterEdge(line, true)}>
                          Disconnect
                        </button>
                        <button className="primary" onClick={() => alterEdge(line)}>
                          Save link
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
              {modal === 'add' && (
                <AddMenu
                  picked={picked.length}
                  create={(k, seed) => {
                    if (k === 'group') return makeGroup(seed.trim() || undefined)
                    const parent =
                      k === 'shot' && chosen.length === 1 && chosen[0].kind === 'scene'
                        ? chosen[0].id
                        : undefined
                    add(k, undefined, parent, initialContent(k, seed), !!seed.trim())
                  }}
                  upload={() => {
                    show(null)
                    picker('media')
                  }}
                  studio={() => switchBoard(newsroom())}
                  templates={() => goModal('templates')}
                  help={() => goModal('help')}
                  demo={() => switchBoard(timelineDemo())}
                />
              )}
              {modal === 'settings' && (
                <>
                  <AISettings
                    onChange={(label) => {
                      setAI(label)
                      setModelEnabled(!!label)
                    }}
                  />
                  <button
                    className="control"
                    onClick={() => {
                      night(!dark)
                      try {
                        localStorage.setItem('bs-theme', !dark ? 'night' : 'day')
                      } catch {}
                    }}
                  >
                    {dark ? <Sun /> : <Moon />}
                    {dark ? 'Light' : 'Dark'} canvas
                  </button>
                  <button className="option" onClick={() => show('help')}>
                    <CircleHelp />
                    Keyboard shortcuts
                    <ChevronRight />
                  </button>
                  <small>
                    BlankSpace 4.1.0 · {status}. Download a project backup before changing browsers or
                    clearing site data.
                  </small>
                </>
              )}
              {(modal === 'confirmAI' || modal === 'analyze') && (
                <>
                  <p>
                    The selected model will receive your prompt and the IDs, types, text, translations
                    and editorial fields of {context.length} included cards. Long fields will be
                    truncated. Media files and unselected cards stay here.
                  </p>
                  <details>
                    <summary>Review prompt and text</summary>
                    <p>{modal === 'analyze' ? board.flow?.prompt : prompt}</p>
                    {context.map((c) => (
                      <div className="proposal" key={c.id}>
                        <b>{c.title.slice(0, 500) || c.kind}</b>
                        <p>{c.body.slice(0, 5000)}</p>
                      </div>
                    ))}
                  </details>
                  {context.length > 100 && (
                    <p>
                      Use a narrower filter or select up to 100 cards in Table and start a workflow on
                      the selection.
                    </p>
                  )}
                  <p>
                    Only send material approved for this provider. Check factual claims before using
                    them.
                  </p>
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button
                      className="primary"
                      disabled={context.length > 100 || busy}
                      onClick={() => (modal === 'analyze' ? analyze() : plan(true))}
                    >
                      Request plan
                    </button>
                  </div>
                </>
              )}
              {modal === 'help' && (
                <>
                  <div className="support">
                    {[
                      ['Double-click', 'Create a note or edit a card'],
                      ['Shift + drag', 'Select a region'],
                      ['Shift + click', 'Add or remove a card from selection'],
                      ['Space + drag', 'Pan anywhere'],
                      ['Scroll / pinch', 'Zoom around the pointer'],
                      ['V / H / C', 'Select, pan or connect'],
                      ['N / T', 'Add a sticky note or text card'],
                      ['Tab / Enter', 'Child or sibling in Mind map'],
                      ['F', 'Fit selection or board'],
                      ['Ctrl / ⌘ + G', 'Group selection · add Shift to ungroup'],
                      ['Ctrl / ⌘ + D', 'Duplicate selection'],
                      ['Ctrl / ⌘ + Z', 'Undo · add Shift to redo'],
                      ['Ctrl / ⌘ + K', 'Open AI assistant'],
                    ].map(([a, b]) => (
                      <React.Fragment key={a}>
                        <b>{a}</b>
                        <span>{b}</span>
                      </React.Fragment>
                    ))}
                  </div>
                  <p>
                    Drop project JSON, images, audio, PDFs or videos on the canvas. Click a connector to
                    describe the relationship.
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {sharing && (
        <LivePanel
          info={session}
          incoming={guest}
          title={board.title}
          count={board.cards.length}
          close={() => setSharing(false)}
          join={joinPage}
          stop={disconnect}
          locate={(id) => {
            setSharing(false)
            switchView('canvas')
            const target = stageCards.owner.get(id) || id
            select([target])
            focusCards([target])
          }}
        />
      )}
      {switching && <div className="pg-wait" />}
      {dragging && (
        <div className="dropScreen">
          <FileUp />
          Drop files to import
        </div>
      )}
      {(message || fileBusy) && (
        <div role="status" className="toast">
          {fileBusy ? 'Processing files…' : message}
        </div>
      )}
    </main>
  )
}
function moveItem(items: Card[], i: number, d: number) {
  const ids = items.map((c) => c.id)
  ;[ids[i + d], ids[i]] = [ids[i], ids[i + d]]
  return ids
}
function kindsIn(cards: Card[]) {
  const map = new Map<Kind, number>()
  for (const c of cards) map.set(c.kind, (map.get(c.kind) || 0) + 1)
  return [...map].map(([k, n]) => (
    <span key={k}>
      {label(k)} · {n}
    </span>
  ))
}
import sampleTX from '../examples/Tokyo-after-dark.transcriber.json'
import sampleFC from '../examples/Tokyo-after-dark.firstcut.json'
createRoot(document.getElementById('root')!).render(<App />)
