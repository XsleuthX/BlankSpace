import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUp,
  Sparkles,
  Check,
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
  SlidersHorizontal,
  GitBranch,
  ChevronLeft,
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
  web,
  titleOf,
} from './model'
import { sample, timelineDemo } from './sample'
import { requestPlan } from './ai'
import { AISettings } from './AISettings'
import { timelineDefaults, timelineSummary } from './timeline'
import { nodeSummary } from './nodes'
import { AddMenu } from './AddMenu'
import {
  canvasPatch,
  erase,
  fitAncestors,
  fitFrame,
  frameSelection,
  inside,
  isFrame,
  members,
  migrateGroups,
  reassign,
  dropTarget,
} from './groups'
import {
  type Parsed,
  readBoard,
  lastBoard,
  listBoards,
  writeBoard,
  removeBoard,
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
import { FlowPanel, examples } from './Flow'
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
  | 'import'
  | 'export'
  | 'boards'
  | 'clear'
  | 'link'
  | 'settings'
  | 'media'
  | 'edge'
  | 'add'
  | 'templates'
  | 'handoff'
  | 'help'
  | 'confirmAI'
  | 'analyze'
  | 'removeBoard'
  | 'new'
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
  const [ready, setReady] = useState(false),
    [status, saveStatus] = useState('Opening…'),
    [view, viewTo] = useState<View>('canvas'),
    [picked, select] = useState<string[]>([]),
    [tool, setTool] = useState<Tool>('select')
  const [modal, show] = useState<Modal | null>(null),
    [inspect, edit] = useState(''),
    [source, setSource] = useState(''),
    [media, lightbox] = useState(''),
    [line, setLine] = useState<Edge>(),
    [form, setForm] = useState(''),
    [target, setTarget] = useState('')
  const [boards, setBoards] = useState<Awaited<ReturnType<typeof listBoards>>>([]),
    [parsed, stage] = useState<Parsed>(),
    [iv, setIv] = useState<View>('canvas'),
    [append, setAppend] = useState(false)
  const [handoff, setHandoff] = useState<Output>('csv'),
    [handoffIds, setIds] = useState<string[]>([]),
    [isStep, pendingStep] = useState(false)
  const [prompt, compose] = useState(''),
    [promptOpen, expand] = useState(false),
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
  const [rename, renaming] = useState(false),
    [dragging, hover] = useState(false),
    [fileBusy, loading] = useState(false)
  const cam = useRef<Camera>(null),
    input = useRef<HTMLInputElement>(null),
    command = useRef<HTMLInputElement>(null),
    notice = useRef(0),
    generation = useRef(0),
    attach = useRef(''),
    importStep = useRef(false)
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
  function commit(b: Board, key = '') {
    const now = Date.now(),
      prev = bref.current
    if (b === prev) return
    if (!key || coalesce.current.key !== key || now - coalesce.current.time > 850)
      history.current = [...history.current.slice(-69), prev]
    coalesce.current = { key, time: now }
    future.current = []
    update({ ...b, updated: now })
  }
  function undo(redo = false) {
    const src = redo ? future : history,
      dst = redo ? history : future
    const old = src.current.pop()
    if (!old) return
    dst.current.push(bref.current)
    coalesce.current.key = ''
    update({ ...old, updated: Date.now() })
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
    renaming(false)
  }
  function switchView(v: View, filter: string[] | null = null) {
    edit('')
    show(null)
    viewTo(v)
    setSource('')
    setTool('select')
    setFocus(filter)
    expand(false)
  }
  async function save(b: Board) {
    const seq = ++generation.current
    try {
      await writeBoard(b)
      if (seq === generation.current) saveStatus(temporary(b.cards) ? 'Media unsaved' : 'Saved locally')
    } catch {
      if (seq === generation.current) saveStatus('Export to save')
    }
  }
  function switchBoard(b: Board, next: View = 'canvas') {
    clearTimeout(pendingSave.current)
    if (ready && b.id !== bref.current.id) {
      if (temporary(bref.current.cards) || status === 'Export to save')
        toast('This board is in memory only. Export a backup before closing the app.')
      void save(bref.current)
    }
    history.current = []
    future.current = []
    update({ ...b, cards: migrateGroups(b.cards) })
    setFocus(null)
    clearUI()
    viewTo(next)
    compose('')
  }
  useEffect(() => {
    lastBoard()
      .then((b) => switchBoard(b || sample()))
      .catch(() => switchBoard(sample()))
      .finally(() => setReady(true))
  }, [])
  useEffect(() => {
    if (!ready) return
    document.title = board.title + ' · BlankSpace'
    saveStatus('Saving…')
    pendingSave.current = window.setTimeout(() => {
      pendingSave.current = 0
      void save(board)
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
  }, [board, ready])
  function patch(m: Map<string, Partial<Card>>, key = '') {
    const b = bref.current
    commit({ ...b, cards: b.cards.map((c) => (m.has(c.id) ? { ...c, ...m.get(c.id) } : c)) }, key)
  }
  function change(id: string, p: Partial<Card>, field = '') {
    const before = bref.current,
      old = before.cards.find((c) => c.id === id)
    if (!old) return
    if (p.kind && p.kind !== old.kind) {
      const meta = { ...old.meta }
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
  function makeGroup() {
    if (!picked.length) {
      add('group')
      return
    }
    try {
      const result = frameSelection(board.cards, picked)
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
      return n && isFrame(n) && !n.locked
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
  function add(kind: Kind, at?: Point, parent?: string, props: Partial<Card> = {}) {
    const a = at || cam.current?.center() || blank(),
      par = parent && index.get(parent)
    let n = card({
      kind,
      parentId: parent,
      x: a.x - 134,
      y: a.y - 88,
      ...(kind === 'task'
        ? { title: 'Checklist', body: '[ ] New task' }
        : kind === 'note'
          ? { color: '#fff3bb' }
          : kind === 'group'
            ? { title: 'New group', w: 412, h: 315, color: '#855cf0', meta: { frame: true } }
            : kind === 'timeline'
              ? timelineDefaults()
              : [
                    'quote',
                    'clip',
                    'story',
                    'question',
                    'claim',
                    'reference',
                    'scene',
                    'shot',
                    'source',
                  ].includes(kind)
                ? { w: 300, h: 218 }
                : {}),
      ...props,
    })
    const b = bref.current
    let repositioned = false
    if (!par) {
      n.x = a.x - n.w / 2
      n.y = a.y - n.h / 2
      if (!at) {
        const free = openPosition(b.cards, n)
        repositioned = free.x !== n.x || free.y !== n.y
        Object.assign(n, free)
      }
    }
    if (par && isFrame(par)) {
      if (par.locked) return toast('Unlock the group first.')
      n.parentId = undefined
      n.groupId = par.id
      const siblings = b.cards.filter((s) => s.groupId === par.id)
      n.x = par.x + 24
      n.y = siblings.reduce((v, s) => Math.max(v, s.y + s.h + 20), par.y + 59)
    } else if (par) {
      n.x = par.x + par.w + 92
      n.y = b.cards
        .filter((c) => c.parentId === parent)
        .reduce((y, c) => Math.max(y, c.y + c.h + 32), par.y)
      if (par.groupId) n.groupId = par.groupId
    } else if (!isFrame(n) && view === 'canvas' && at) n.groupId = dropTarget(b.cards, n, new Set())
    const updated = [...b.cards, n].map((c) =>
      c.id === parent ? { ...c, collapsed: false, meta: { ...c.meta, folded: false } } : c,
    )
    commit({
      ...b,
      cards: fitAncestors(updated, [n.id]),
      edges: n.parentId ? [...b.edges, { id: uid(), from: n.parentId, to: n.id }] : b.edges,
    })
    clearUI()
    switchView(view === 'map' && !['group', 'timeline'].includes(kind) ? 'map' : 'canvas')
    select([n.id])
    edit(n.id)
    if (repositioned || parent || !activeView || kind === 'timeline' || kind === 'group')
      focusCards(parent ? [parent, n.id] : [n.id])
  }
  function remove(ids = picked) {
    const set = new Set(ids.filter((id) => !index.get(id)?.locked))
    if (!set.size) return toast('Unlock this card to delete it.')
    commit(erase(board, [...set]))
    clearUI()
  }
  function duplicate(ids = picked) {
    const selected = members(board.cards, ids),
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
    select(part.cards.map((c) => c.id))
    edit('')
    setFocus(null)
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
    const old = index.get(id)?.parentId
    if (old === parentId) return
    const edges = board.edges.filter((e) => !(e.from === old && e.to === id))
    if (parentId && !edges.some((e) => e.from === parentId && e.to === id))
      edges.push({ id: uid(), from: parentId, to: id })
    commit({
      ...board,
      cards: board.cards.map((c) =>
        c.id === id
          ? { ...c, parentId: parentId || undefined }
          : c.id === parentId
            ? { ...c, collapsed: false }
            : c,
      ),
      edges,
    })
  }
  function action(k: string, id: string) {
    const current = index.get(id)
    if (k === 'Play') return open(id)
    if (k === 'Add shot') return add('shot', undefined, id)
    if (k === 'Parent' && active) return reparent(active.id, id)
    if (k === 'Reveal' && current) {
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
          ? board.cards
              .filter((n) => n.id !== active.id && !n.groupId && !isFrame(n) && inside(n, active))
              .map((n) => n.id)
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
  function open(id: string) {
    if (index.get(id)?.mediaType) {
      lightbox(id)
      show('media')
    } else edit(id)
  }
  function openBoards() {
    show('boards')
    void save(board)
      .then(() => listBoards())
      .then(setBoards)
      .catch(fail)
  }
  function picker(mode: 'json' | 'media' | 'one' | 'step', id = '') {
    const el = input.current!
    el.value = ''
    el.multiple = mode === 'media'
    attach.current = id
    importStep.current = mode === 'step'
    el.accept =
      mode === 'json' || mode === 'step'
        ? '.json,application/json'
        : 'image/*,video/*,audio/*,application/pdf'
    el.click()
  }
  function preview(raw: any, name: string) {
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
      const pos = position || cam.current?.center() || blank(),
        items: Card[] = []
      for (const f of list) {
        const type = f.type === 'application/pdf' ? 'pdf' : f.type.split('/')[0]
        if (type !== 'image' && type !== 'video' && type !== 'audio' && type !== 'pdf')
          throw Error('Use images, audio, video, PDFs or project JSON.')
        const assetId = await stash(f),
          a = items.length
        items.push(
          card({
            kind: type,
            title: f.name,
            assetId,
            mediaType: type,
            x: pos.x - 135 + (a % 3) * 300,
            y: pos.y - 112 + Math.floor(a / 3) * 248,
            w: 270,
            h: type === 'image' ? 220 : 152,
          }),
        )
      }
      const b = bref.current
      if (attach.current && index.has(attach.current)) {
        const n = items[0]
        change(attach.current, { assetId: n.assetId, mediaType: n.mediaType, media: undefined })
      } else {
        if (position) for (const item of items) item.groupId = dropTarget(b.cards, item, new Set())
        commit({
          ...b,
          cards: fitAncestors(
            [...b.cards, ...items],
            items.map((i) => i.id),
          ),
        })
        clearUI()
        switchView('canvas')
        select(items.map((n) => n.id))
        if (items.length > 1 || !activeView) focusCards(items.map((c) => c.id))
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
      } else switchBoard(next, iv)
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
    const valid = ids.filter((id) => index.has(id))
    if (!valid.length) return toast('No cards to export.')
    setHandoff(k)
    setIds(valid)
    pendingStep(step)
    show('handoff')
  }
  async function finishExport(k: Output | 'project', ids: string[] = [], step = false) {
    loading(true)
    try {
      await send(board, k, ids.map((id) => index.get(id)!).filter(Boolean))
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
    expand(false)
    setForm('')
    if (k === 'import') {
      stage(undefined)
      importStep.current = false
    }
    show(k)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modal) show(null)
        else if (inspect) edit('')
        else clearUI()
        return
      }
      if (['Enter', ' '].includes(e.key) && (e.target as HTMLElement).closest('button,summary,a')) return
      if (modal || e.isComposing || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return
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
        select(shown.map((n) => n.id))
        return
      }
      if (mod && k === 'd') {
        e.preventDefault()
        duplicate()
        return
      }
      if (mod && k === 'k') {
        e.preventDefault()
        choose('')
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
      if (modal || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || !e.clipboardData)
        return
      if (e.clipboardData.files.length) {
        attach.current = ''
        void files(Array.from(e.clipboardData.files))
        return
      }
      const t = e.clipboardData.getData('text/plain').trim()
      if (t) {
        if (web(t)) urlCard(t)
        else add('note', undefined, undefined, { body: t })
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
    }
  })
  function urlCard(t: string) {
    const url = web(t)
    if (!url) return toast('Enter a complete http or https link.')
    const u = new URL(url),
      kind = /\.(jpe?g|webp|png|gif|avif)$/i.test(u.pathname)
        ? 'image'
        : /\.(mp4|webm)$/i.test(u.pathname)
          ? 'video'
          : 'source'
    add(kind, undefined, undefined, {
      title: u.hostname,
      url,
      mediaType: kind === 'source' ? undefined : kind,
    })
  }
  function reorder(id: string, before: string) {
    if (id === before) return
    const c = index.get(id)
    if (!c) return
    const cards = board.cards.filter((n) => n.id !== id),
      i = cards.findIndex((n) => n.id === before)
    cards.splice(i < 0 ? cards.length : i, 0, c)
    commit({ ...board, cards })
  }
  const handoffCards = handoffIds.map((id) => index.get(id)).filter(Boolean) as Card[]
  if (!ready) return <div className="loader">Opening BlankSpace…</div>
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
        attach.current = ''
        void files(Array.from(e.dataTransfer.files), cam.current?.world(e.clientX, e.clientY))
      }}
    >
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => void files(Array.from(e.target.files || []))}
      />
      <header className="top">
        <button className="brand" title="My boards" onClick={openBoards}>
          <span className="brandIcon">
            <i />
            <i />
          </span>
          <strong>BlankSpace</strong>
        </button>
        <i className="divider" />
        {rename ? (
          <input
            autoFocus
            onFocus={(e) => e.target.select()}
            className="rename"
            defaultValue={board.title}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              renaming(false)
              if (e.target.value.trim()) commit({ ...board, title: e.target.value.trim() })
            }}
          />
        ) : (
          <button className="boardName" onClick={openBoards}>
            <span>{board.title}</span>
            <ChevronDown size={16} />
          </button>
        )}
        <div className="inline toolsHist">
          <i className="divider" />
          <button title="Undo (Ctrl Z)" disabled={!history.current.length} onClick={() => undo()}>
            <Undo2 />
          </button>
          <button title="Redo" disabled={!future.current.length} onClick={() => undo(true)}>
            <Redo2 />
          </button>
        </div>
        <span className={'saveState ' + (status.includes('save') ? 'warning' : '')} title={status}>
          <CheckCheck size={16} />
          {status}
        </span>
        <div className="stretch" />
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
        {activeView ? (
          <Surface
            ref={cam}
            key={board.id + view + (focus ? 'scope' : 'all')}
            cards={shown}
            edges={board.edges}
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
            commit={(m, resize) => commit(canvasPatch(board, m, resize))}
            link={connect}
            edge={edgeEdit}
            action={action}
            empty={(pos) => add('note', pos)}
          />
        ) : view === 'flow' ? (
          <FlowPanel
            board={board}
            choose={choose}
            update={(flow) => commit({ ...board, flow })}
            run={run}
            result={() => switchView(board.flow!.plan.view, board.flow!.ids)}
            pick={() => picker('step')}
            sel={picked}
          />
        ) : (
          <Collections
            key={board.id + view + (focus ? 'scope' : 'all')}
            view={view}
            cards={shown}
            all={board.cards}
            select={select}
            selected={picked}
            edit={edit}
            change={change}
            reorder={reorder}
            open={open}
          />
        )}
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
                <button title="Group selection" onClick={makeGroup}>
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
              <button className="dock" title="My boards" onClick={openBoards}>
                <PanelLeft />
              </button>
              <button title="Keyboard shortcuts" onClick={() => show('help')}>
                <CircleHelp />
              </button>
            </>
          ) : null}
        </aside>
        <div
          className={'ask dock ' + (promptOpen ? 'expanded' : '')}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {promptOpen && (
            <div className="suggest">
              <div className="inline">
                <strong>{model ? ai : 'Local rules'}</strong>
                {model && (
                  <button title="Include this board" onClick={() => select(board.cards.map((c) => c.id))}>
                    All cards
                  </button>
                )}
                {model && picked.length > 0 && <button onClick={() => select([])}>Clear</button>}
                <small>
                  {model
                    ? picked.length + ' cards included'
                    : picked.length
                      ? picked.length + ' selected'
                      : 'Current board'}
                </small>
                <div className="stretch" />
                <button onClick={() => goModal('settings')} title="Planner settings">
                  <SlidersHorizontal />
                </button>
              </div>
              {examples.slice(0, 3).map((s) => (
                <button key={s} onClick={() => choose(s)}>
                  <GitBranch />
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void plan()
            }}
          >
            <button
              type="button"
              className="spark"
              title="Workflow examples"
              onClick={() => choose(prompt)}
            >
              <Sparkles />
            </button>
            <input
              ref={command}
              value={prompt}
              maxLength={4000}
              onFocus={() => expand(true)}
              onChange={(e) => compose(e.target.value)}
              placeholder={
                busy ? 'Planning…' : model ? 'Ask AI to build a workflow…' : 'Describe a workflow…'
              }
              aria-label="Workflow prompt"
            />
            <button type="submit" title="Build workflow" disabled={busy} className="submit">
              <ArrowUp />
            </button>
          </form>
        </div>
        {active && (
          <Inspector
            key={active.id}
            b={board}
            c={active}
            close={() => edit('')}
            change={(p, field) => change(active.id, p, field)}
            attach={() => picker('one', active.id)}
            open={() => open(active.id)}
            edge={edgeEdit}
            parent={(pid) => reparent(active.id, pid)}
            action={action}
          />
        )}
      </div>

      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !fileBusy) show(null)
          }}
        >
          <section role="dialog" aria-modal="true" className={'dialog panel ' + modal}>
            <div className="panelTitle">
              <h2>
                {
                  {
                    boards: 'My boards',
                    import: 'Import project',
                    export: 'Export',
                    settings: 'Workspace settings',
                    media: full?.title || 'Media',
                    link: 'Add a web link',
                    clear: 'Clear this board?',
                    edge: 'Connection',
                    add: 'Add to canvas',
                    templates: 'Templates',
                    handoff: 'Review export',
                    help: 'Canvas shortcuts',
                    confirmAI: 'Send to ' + ai + '?',
                    analyze: 'Send to ' + ai + '?',
                    removeBoard: 'Delete saved board?',
                    new: 'New board',
                  }[modal]
                }
              </h2>
              <button title="Close" onClick={() => show(null)}>
                <X />
              </button>
            </div>
            <div className="dialogBody">
              {modal === 'boards' && (
                <>
                  <div className="wrap">
                    <button className="control" onClick={() => goModal('new')}>
                      <Plus />
                      New board
                    </button>
                    <button className="control" onClick={() => goModal('templates')}>
                      <LayoutGrid />
                      Templates
                    </button>
                    <button
                      className="control"
                      onClick={() => {
                        show(null)
                        renaming(true)
                      }}
                    >
                      <Pencil />
                      Rename
                    </button>
                  </div>
                  <small>Stored in this browser · {status}</small>
                  {boards.map((b) => (
                    <div className="boardRow" key={b.id}>
                      <button
                        onClick={async () => {
                          try {
                            const saved = await readBoard(b.id)
                            if (!saved) throw Error('This board is unavailable.')
                            if (b.id !== board.id) switchBoard(saved)
                            else show(null)
                          } catch (e) {
                            fail(e)
                          }
                        }}
                      >
                        <Folder />
                        <span>
                          {b.title}
                          <small>
                            {b.count} cards · {new Date(b.updated).toLocaleDateString()}
                          </small>
                        </span>
                        {b.id === board.id && <Check />}
                      </button>
                      {b.id !== board.id && (
                        <button
                          title="Remove saved board"
                          onClick={() => {
                            setTarget(b.id)
                            show('removeBoard')
                          }}
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="wrap">
                    <button onClick={() => goModal('import')}>
                      <Upload />
                      Import
                    </button>
                    <button onClick={() => goModal('export')}>
                      <Download />
                      Export
                    </button>
                    <button onClick={() => goModal('settings')}>
                      <Settings2 />
                      Settings
                    </button>
                    <button className="dangerText" onClick={() => goModal('clear')}>
                      Clear board
                    </button>
                  </div>
                </>
              )}
              {modal === 'removeBoard' && (
                <>
                  <p>
                    Delete “{boards.find((b) => b.id === target)?.title}” from this browser? This action
                    cannot be undone.
                  </p>
                  <div className="end">
                    <button onClick={openBoards}>Cancel</button>
                    <button
                      className="danger"
                      onClick={() => removeBoard(target).then(openBoards).catch(fail)}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
              {modal === 'clear' && (
                <>
                  <p>
                    Remove every card, connection and workflow from “{board.title}”? You can undo this while
                    the board stays open.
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
                      Clear board
                    </button>
                  </div>
                </>
              )}
              {modal === 'new' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    switchBoard(fresh(form.trim() || 'Untitled board'))
                  }}
                >
                  <label>
                    Board name
                    <input
                      autoFocus
                      value={form}
                      placeholder="Untitled board"
                      onChange={(e) => setForm(e.target.value)}
                    />
                  </label>
                  <div className="end">
                    <button className="primary">Create board</button>
                  </div>
                </form>
              )}
              {modal === 'templates' && (
                <>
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
                      Night shift<small>Explore a media timeline with linked notes and grouped shots</small>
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
              {modal === 'import' && !parsed && (
                <>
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
                    <span>Original 4.x boards and V2 snapshots</span>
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
                        {parsed.source} · {parsed.cards.length} cards · {parsed.edges.length} connections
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
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={append}
                          onChange={(e) => setAppend(e.target.checked)}
                        />
                        Add to the current board
                      </label>
                    </>
                  )}
                  <div className="end">
                    <button onClick={() => show(null)}>Cancel</button>
                    <button className="primary" onClick={doImport} disabled={fileBusy}>
                      {append ? 'Add cards' : 'Open as new board'}
                    </button>
                  </div>
                </>
              )}
              {modal === 'export' && (
                <>
                  <button className="option" onClick={() => finishExport('project')}>
                    <FileJson />
                    <span>
                      BlankSpace project<small>Entire board, connections, workflow and local media</small>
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
                        Preview shows 300 cards. All {handoffCards.length} are included. Use the Table view
                        to narrow the selection.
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
              {modal === 'link' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    urlCard(form)
                  }}
                >
                  <label>
                    Website or media URL
                    <input
                      type="url"
                      autoFocus
                      required
                      value={form}
                      onChange={(e) => setForm(e.target.value)}
                      placeholder="https://"
                    />
                  </label>
                  <button className="primary">Add link</button>
                </form>
              )}
              {modal === 'media' && full && (
                <>
                  <MediaPreview c={full} />
                  {!!full.meta?.credit && <small>{String(full.meta.credit)}</small>}
                  <p>{full.body}</p>
                </>
              )}
              {modal === 'edge' && line && (
                <>
                  <p>
                    {index.get(line.from)?.title || 'Card'} · {index.get(line.to)?.title || 'Card'}
                  </p>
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
                  <div className="end">
                    <button className="dangerText" onClick={() => alterEdge(line, true)}>
                      Disconnect
                    </button>
                    <button className="primary" onClick={() => alterEdge(line)}>
                      Save link
                    </button>
                  </div>
                </>
              )}
              {modal === 'add' && (
                <AddMenu
                  picked={picked.length}
                  create={(k) => {
                    if (k === 'source') return goModal('link')
                    if (k === 'media') {
                      show(null)
                      picker('media')
                      return
                    }
                    if (k === 'group') return makeGroup()
                    add(k)
                  }}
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
                    BlankSpace 2.1 · {status}. Download a project backup before changing browsers or
                    clearing site data.
                  </small>
                </>
              )}
              {(modal === 'confirmAI' || modal === 'analyze') && (
                <>
                  <p>
                    The selected model will receive your prompt and the IDs, types, text, translations and
                    editorial fields of {context.length} included cards. Long fields will be truncated.
                    Media files and unselected cards stay here.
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
                      Use a narrower filter or select up to 100 cards in Table and start a workflow on the
                      selection.
                    </p>
                  )}
                  <p>
                    Only send material approved for this provider. Check factual claims before using them.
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
                      ['Ctrl / ⌘ + K', 'Open workflow prompt'],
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
