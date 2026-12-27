import { appearanceProps } from './cardStyle'
import { MapFace } from './MapTools'
import type { ViewEdge } from './mapView'
import React, {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Pencil,
  Palette,
  Copy,
  Link2,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Minus,
  Scan,
  ChevronRight,
  ChevronDown,
  Scaling,
  MoveDiagonal2,
  Check,
  X,
} from 'lucide-react'
import { type Edge, type Card, type Point, bounds, clip, isAxis } from './model'
import {
  canvasLayout,
  captureAssignments,
  releaseTargets,
  isFrame,
  moving,
  dropTarget,
  isLocked,
  lockedByGroup,
} from './groups'
import './groups.css'
import {
  canResize,
  dragSize,
  mapSizePatch,
  minimumSize,
  resizePatch,
  sizedTree,
  sizeLimit,
  type Size,
} from './resize'
import { TimelineFace } from './Timeline.tsx'
import { GroupHeader } from './GroupFields'
import { Face, LockBadge } from './Cards'
export type Tool = 'select' | 'pan' | 'link'
export interface Camera {
  center: () => Point
  fit: (ids?: string[]) => void
  zoom: (n: number) => void
  world: (a: number, b: number) => Point
}
type Args = {
  cards: Card[]
  allCards?: Card[]
  edges: Edge[]
  map: boolean
  locks: Map<string, Card>
  mapLayout?: ReturnType<typeof sizedTree> & { matches: Set<string>; expandable: boolean }
  cameraKey?: string
  tool: Tool
  selected: string[]
  select: (ids: string[]) => void
  edit: (id: string) => void
  open: (id: string) => void
  quote?: (id: string, body: string, page: number) => void
  change: (id: string, p: Partial<Card>) => void
  commit: (patch: Map<string, Partial<Card>>, resize: boolean) => void
  link: (id: string) => void
  edge: (e: Edge) => void
  action: (k: string, id: string) => void
  empty: (p: Point) => void
}
const pathData = (a: Card, b: Card, e: Edge) => {
  const x = a.x + a.w / 2,
    y = a.y + a.h / 2,
    u = b.x + b.w / 2,
    v = b.y + b.h / 2
  const hor = Math.abs(u - x) > Math.abs(v - y) * 0.68
  const d = hor ? Math.sign(u - x) : Math.sign(v - y)
  const sx = hor ? x + (d * a.w) / 2 : x,
    sy = hor ? y : y + (d * a.h) / 2,
    ex = hor ? u - (d * b.w) / 2 : u,
    ey = hor ? v : v - (d * b.h) / 2
  const mx = (sx + ex) / 2,
    my = (sy + ey) / 2
  return {
    sx,
    sy,
    ex,
    ey,
    mx,
    my,
    path:
      'M ' +
      sx +
      ' ' +
      sy +
      ' C ' +
      (e.c1 ? e.c1.x + ' ' + e.c1.y : hor ? mx + ' ' + sy : sx + ' ' + my) +
      ' ' +
      (e.c2 ? e.c2.x + ' ' + e.c2.y : hor ? mx + ' ' + ey : ex + ' ' + my) +
      ' ' +
      ex +
      ' ' +
      ey,
  }
}
const Wire = memo(({ a, b, e, edge }: { a: Card; b: Card; e: Edge; edge: (e: Edge) => void }) => {
  const d = pathData(a, b, e)
  if ((e as ViewEdge).guide)
    return <path className="guideWire" d={d.path} stroke="currentColor" strokeWidth={2} fill="none" />
  return (
    <g
      className="wire"
      onPointerDown={(ev) => {
        ev.stopPropagation()
        edge(e)
      }}
    >
      <path
        d={d.path}
        stroke="transparent"
        strokeWidth={18}
        fill="none"
        style={{ pointerEvents: 'stroke' }}
      />
      <path d={d.path} stroke="currentColor" strokeWidth={2.1} fill="none" />
      <circle cx={d.sx} cy={d.sy} r="3.5" />
      <circle cx={d.ex} cy={d.ey} r="3.5" />
      {e.label && (
        <text x={d.mx} y={d.my + 4} textAnchor="middle">
          {e.label.slice(0, 28)}
        </text>
      )}
    </g>
  )
})
type Drag = {
  op: 'move' | 'resize' | 'pan' | 'box' | 'pinch' | 'idle'
  sx: number
  sy: number
  dx: number
  dy: number
  cx: number
  cy: number
  zoom: number
  dist: number
  target?: Card
  min?: Size
  ids: Set<string>
  before: string[]
}
// These controls own their gesture, including pointer capture, double-click and wheel.
const interactive = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest(
    'button,a,input,textarea,select,summary,video,audio,iframe,[contenteditable=true],[role=button],[data-no-drag],.tlScroll,.tlFoot,.pdf-interactive,.pb-player',
  )
const dragged = (d: Drag) => Math.abs(d.dx) + Math.abs(d.dy) > 2

function listRect(c: Card, rect: { l: number; r: number; t: number; b: number }) {
  return c.x + c.w >= rect.l && c.x <= rect.r && c.y + c.h >= rect.t && c.y <= rect.b
}
// Per-tab viewport memory. Never serialize the camera into a project's card geometry.
const cameras = new Map<string, { x: number; y: number; z: number; width: number; height: number }>()
export const Surface = forwardRef<Camera, Args>(function Surface(p, ref) {
  const controls = useRef<HTMLDivElement>(null),
    pinned = useRef<Card | undefined>(undefined)
  const host = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null),
    camera = useRef({ x: 0, y: 0, z: 1 }),
    drag = useRef<Drag | null>(null)
  const points = useRef(new Map<number, Point>()),
    space = useRef(false)
  const skipGripClick = useRef(false)
  const keyDraft = useRef<{ id: string; patch: Partial<Card> } | null>(null)
  const [entry, setEntry] = useState<string>()
  const [changes, preview] = useState(new Map<string, Partial<Card>>()),
    [marquee, box] = useState<any>(null)
  const [zoom, percent] = useState(100),
    [clipRect, setRect] = useState({ l: -1000, r: 2000, t: -1000, b: 2000 })
  const all = useMemo(
    () => (p.map ? (p.mapLayout ?? sizedTree(p.cards, p.edges)) : canvasLayout(p.cards, p.edges)),
    [p.cards, p.edges, p.map, p.mapLayout],
  )
  const allCards = p.allCards ?? p.cards
  const raw = useMemo(() => new Map(p.cards.map((c) => [c.id, c])), [p.cards])
  const base = useMemo(() => new Map(all.cards.map((c) => [c.id, c])), [all.cards])
  const visible = useMemo(() => all.cards.filter((c) => listRect(c, clipRect)), [all.cards, clipRect])
  const selected = new Set(p.selected),
    frame = useRef(0),
    timer = useRef(0)
  const point = (x: number, y: number) => {
    const r = host.current!.getBoundingClientRect(),
      cam = camera.current
    return { x: (x - r.x - cam.x) / cam.z, y: (y - r.y - cam.y) / cam.z }
  }
  const center = () => {
    const r = host.current!.getBoundingClientRect()
    return point(r.x + r.width / 2, r.y + r.height / 2)
  }
  // The controls stay at finger size, even if a large board is zoomed out.
  function moveControls() {
    const el = host.current,
      bar = controls.current,
      c = pinned.current
    if (!el || !bar || !c) return
    const cam = camera.current,
      small = el.clientWidth < 761
    const x = cam.x + c.x * cam.z,
      y = cam.y + c.y * cam.z,
      w = c.w * cam.z,
      h = c.h * cam.z
    const max = el.clientHeight - (small ? 174 : 110),
      min = p.map ? (small ? 165 : 126) : small ? 118 : 80
    bar.hidden = x + w < 0 || x > el.clientWidth || y + h < 0 || y > el.clientHeight
    if (bar.hidden) return
    const above = y - bar.offsetHeight - 13
    const left = clip(
      x + w * 0.5 - bar.offsetWidth * 0.5,
      small ? 7 : 83,
      el.clientWidth - bar.offsetWidth - 8,
    )
    const below = y + h + 38
    const top = clip(above < min && below < max ? below : above, min, max)
    bar.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)'
  }
  function draw(recalc = false) {
    const el = host.current
    if (!el || !world.current) return
    const { x, y, z } = camera.current
    world.current.style.setProperty('--handle-scale', String(1 / z))
    world.current.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + z + ')'
    const step = z < 0.55 ? 48 * z : z > 1.7 ? 12 * z : 24 * z
    el.style.backgroundSize = step + 'px ' + step + 'px'
    el.style.backgroundPosition = x + 'px ' + y + 'px'
    percent(Math.round(z * 100))
    moveControls()
    clearTimeout(timer.current)
    const update = () =>
      setRect({
        l: (-x - 500) / z,
        r: (el.clientWidth - x + 500) / z,
        t: (-y - 450) / z,
        b: (el.clientHeight - y + 450) / z,
      })
    if (recalc) update()
    else timer.current = window.setTimeout(update, 80)
  }
  function fit(ids?: string[]) {
    const el = host.current!,
      list = ids?.length ? all.cards.filter((n) => ids.includes(n.id)) : all.cards
    const a = bounds(list),
      small = el.clientWidth <= 760,
      inspector = !small && ids?.length ? el.parentElement?.querySelector('.inspector') : null,
      w = el.clientWidth - (inspector ? inspector.clientWidth + 17 : 0),
      h = el.clientHeight
    const side = small ? 32 : inspector ? 120 : 204,
      top = p.map ? (small ? 172 : 141) : small ? 113 : 99,
      bottom = small ? 155 : 119
    let z = list.length
      ? clip(Math.min((w - side) / a.w, (h - top - bottom) / a.h), small ? 0.27 : 0.11, 1.14)
      : 1
    if (!ids?.length && z < (small ? 0.35 : 0.33) && a.h > 2400) {
      z = small ? 0.72 : 0.84
      camera.current = { x: small ? 25 : 115, y: top - a.y * z, z }
    } else
      camera.current = {
        x: w / 2 - (a.x + a.w / 2) * z + (small ? 0 : inspector ? 38 : 12),
        y: top + (h - top - bottom) / 2 - (a.y + a.h / 2) * z,
        z,
      }
    draw(true)
  }
  function zoomTo(next: number, x?: number, y?: number) {
    const el = host.current!,
      cam = camera.current,
      z = clip(next, 0.045, 4),
      cx = x ?? el.clientWidth / 2,
      cy = y ?? el.clientHeight / 2
    camera.current = { x: cx - ((cx - cam.x) * z) / cam.z, y: cy - ((cy - cam.y) * z) / cam.z, z }
    draw()
  }
  useImperativeHandle(ref, () => ({ center, fit, zoom: (n) => zoomTo(camera.current.z * n), world: point }))
  useLayoutEffect(() => {
    const hostEl = host.current!,
      key = p.cameraKey
    const saved = key && cameras.get(key)
    if (
      saved &&
      saved.width === hostEl.clientWidth &&
      saved.height === hostEl.clientHeight &&
      all.cards.some((c) =>
        listRect(c, {
          l: -saved.x / saved.z,
          r: (saved.width - saved.x) / saved.z,
          t: -saved.y / saved.z,
          b: (saved.height - saved.y) / saved.z,
        }),
      )
    ) {
      camera.current = { x: saved.x, y: saved.y, z: saved.z }
      draw(true)
    } else fit()
    return () => {
      if (key) {
        cameras.delete(key)
        if (cameras.size >= 48) cameras.delete(cameras.keys().next().value!)
        cameras.set(key, { ...camera.current, width: hostEl.clientWidth, height: hostEl.clientHeight })
      }
      clearTimeout(timer.current)
      cancelAnimationFrame(frame.current)
    }
  }, [p.map, p.cameraKey])
  useEffect(() => {
    const el = host.current!
    const wheel = (e: WheelEvent) => {
      if (interactive(e.target) && !(e.target as Element).closest('.grip')) return
      e.preventDefault()
      if (drag.current) return
      const r = el.getBoundingClientRect(),
        cam = camera.current
      if (e.shiftKey || (Math.abs(e.deltaX) > 0 && !e.ctrlKey)) {
        cam.x -= e.deltaX || e.deltaY
        cam.y -= e.deltaX ? e.deltaY : 0
        draw()
      } else zoomTo(cam.z * Math.exp(-clip(e.deltaY, -150, 150) * 0.002), e.clientX - r.x, e.clientY - r.y)
    }
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag.current) {
        skipGripClick.current = true
        cancel()
      }
      if (e.code === 'Space' && !interactive(e.target)) {
        space.current = true
        e.preventDefault()
      }
    }
    const up = () => {
      space.current = false
    }
    const cancel = () => {
      space.current = false
      drag.current = null
      keyDraft.current = null
      points.current.clear()
      cancelAnimationFrame(frame.current)
      preview(new Map())
      box(null)
    }
    const resize = () => draw(true)
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', cancel)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', cancel)
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  const start = (ev: React.PointerEvent, c?: Card, resize = false) => {
    if (ev.button > 1 || (!resize && interactive(ev.target))) return
    if (resize && (ev.button !== 0 || !c || !canResize(c, p.map, p.locks))) return
    setEntry(undefined)
    if (resize) skipGripClick.current = false
    ev.stopPropagation()
    if (p.tool === 'link' && c) {
      p.link(c.id)
      return
    }
    const el = host.current!,
      cam = camera.current
    ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
    points.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    const [one, two] = [...points.current.values()]
    const add = ev.shiftKey || ev.metaKey || ev.ctrlKey
    const d: Drag = {
      op: 'pan',
      cx: cam.x,
      cy: cam.y,
      sx: ev.clientX,
      sy: ev.clientY,
      dx: 0,
      dy: 0,
      zoom: cam.z,
      dist: 0,
      ids: new Set(),
      before: p.selected,
    }
    if (two) {
      const rect = el.getBoundingClientRect()
      cancelAnimationFrame(frame.current)
      skipGripClick.current = true
      d.op = 'pinch'
      d.dist = Math.max(1, Math.hypot(one.x - two.x, one.y - two.y))
      d.sx = (one.x + two.x) / 2 - rect.x
      d.sy = (one.y + two.y) / 2 - rect.y
      preview(new Map())
      box(null)
    } else if (p.tool !== 'pan' && !space.current && ev.button !== 1) {
      if (!c) {
        if (add) d.op = 'box'
        else p.select([])
      } else {
        const ids = resize
          ? [c.id]
          : add
            ? selected.has(c.id)
              ? p.selected.filter((k) => k !== c.id)
              : [...p.selected, c.id]
            : selected.has(c.id)
              ? p.selected
              : [c.id]
        p.select(ids)
        // A locked card is selectable. An attempted move leaves both the
        // card and the camera still, but explicit pan and pinch still work.
        if (isLocked(c, p.locks)) d.op = 'idle'
        else if ((!p.map || resize) && ids.includes(c.id)) {
          d.op = resize ? 'resize' : 'move'
          d.target = c
          if (resize) d.min = minimumSize(c, p.map, allCards)
          d.ids = resize ? new Set(ids) : moving(p.cards, ids, p.locks)
        } else if (p.map && !add) p.select([c.id])
      }
    }
    drag.current = d
  }
  function patches(d: Drag) {
    const m = new Map<string, Partial<Card>>()
    if (d.target) {
      const current = raw.get(d.target.id)
      if (!current || isLocked(current, p.locks)) return m
    }
    if (d.op === 'resize' && d.target && d.min) {
      const patch = dragSize(d.target, d.dx, d.dy, d.zoom, d.min, p.map, p.locks)
      if (patch.w != null) m.set(d.target.id, patch)
    }
    if (d.op === 'move')
      for (const id of d.ids) {
        const c = raw.get(id)
        if (c && !isLocked(c, p.locks)) m.set(id, { x: c.x + d.dx / d.zoom, y: c.y + d.dy / d.zoom })
      }
    return m
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || !points.current.has(e.pointerId)) return
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    d.dx = e.clientX - d.sx
    d.dy = e.clientY - d.sy
    if (d.op === 'idle') return
    if (d.op === 'pinch') {
      const [a, b] = [...points.current.values()]
      if (!b) return
      const rect = host.current!.getBoundingClientRect(),
        z = clip((d.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / d.dist, 0.045, 4)
      camera.current = {
        x: (a.x + b.x) / 2 - rect.x - ((d.sx - d.cx) * z) / d.zoom,
        y: (a.y + b.y) / 2 - rect.y - ((d.sy - d.cy) * z) / d.zoom,
        z,
      }
      draw()
      return
    }
    if (d.op === 'pan') {
      camera.current = { x: d.cx + d.dx, y: d.cy + d.dy, z: d.zoom }
      draw()
      return
    }
    if (d.op === 'box') {
      const a = point(d.sx, d.sy),
        b = point(e.clientX, e.clientY)
      const rect = {
        l: Math.min(a.x, b.x),
        r: Math.max(a.x, b.x),
        t: Math.min(a.y, b.y),
        b: Math.max(a.y, b.y),
      }
      box(rect)
      p.select([...new Set([...d.before, ...visible.filter((c) => listRect(c, rect)).map((c) => c.id)])])
      return
    }
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => preview(dragged(d) ? patches(d) : new Map()))
  }
  function commitSize(id: string, patch?: Partial<Card>) {
    const c = raw.get(id)
    if (!c || !canResize(c, p.map, p.locks) || patch?.w == null || patch.h == null) return
    if (p.map) p.change(id, mapSizePatch(c, patch, p.locks))
    else p.commit(new Map([[id, patch]]), true)
  }

  function keyboardResize(e: React.KeyboardEvent<HTMLButtonElement>, c: Card) {
    if (e.key === 'Tab') e.stopPropagation()
    if (e.key === 'Escape') {
      if (!keyDraft.current) return
      keyDraft.current = null
      preview(new Map())
      e.stopPropagation()
      return
    }
    const origin = base.get(c.id)
    if (
      !origin ||
      !canResize(origin, p.map, p.locks) ||
      !['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(e.key)
    )
      return
    e.preventDefault()
    e.stopPropagation()
    if (p.selected.length !== 1 || !selected.has(c.id)) p.select([c.id])
    setEntry(undefined)
    const step = e.shiftKey ? 10 : 1
    const desired = {
      w: c.w + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
      h: c.h + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
    }
    const patch = resizePatch(origin, desired, minimumSize(origin, p.map, allCards), p.map, p.locks)
    keyDraft.current = { id: c.id, patch }
    preview(patch.w == null ? new Map() : new Map([[c.id, patch]]))
  }
  function finishKeyboard() {
    const draft = keyDraft.current
    if (!draft) return
    keyDraft.current = null
    commitSize(draft.id, draft.patch)
    preview(new Map())
  }
  function finish(ev: React.PointerEvent) {
    if (!points.current.delete(ev.pointerId)) return
    const d = drag.current
    if (!d) return
    drag.current = null
    if (d.op === 'pan' || ev.type !== 'pointerup') skipGripClick.current = true
    cancelAnimationFrame(frame.current)
    if ((d.op === 'move' || d.op === 'resize') && ev.type === 'pointerup') {
      d.dx = ev.clientX - d.sx
      d.dy = ev.clientY - d.sy
      if (dragged(d)) {
        if (d.op === 'resize' && d.target) {
          skipGripClick.current = true
          commitSize(d.target.id, patches(d).get(d.target.id))
        } else {
          const patch = patches(d)
          if (patch.size) p.commit(patch, false)
        }
      }
    }
    preview(new Map())
    box(null)
  }
  const lookup = (id: string) => {
    const c = base.get(id)
    // A display copy lets timeline markers and other inline controls use
    // their existing locked state without changing the saved individual flag.
    if (!c || c.locked) return c
    if (p.locks.has(id)) return { ...c, locked: true }
    return changes.has(id) ? { ...c, ...changes.get(id) } : c
  }
  const captures = useMemo(
    () => (p.map ? new Map<string, string>() : captureAssignments(p.cards, changes, p.locks)),
    [p.cards, changes, p.map, p.locks],
  )
  const releases = useMemo(() => {
    const ids = new Set<string>()
    if (!p.map) {
      for (const [id, patch] of changes) {
        const c = raw.get(id)
        if (!c || (patch.w == null && patch.h == null)) continue
        for (const n of releaseTargets(allCards, c, patch, p.locks)) ids.add(n.id)
      }
    }
    return ids
  }, [allCards, raw, changes, p.map, p.locks])
  const capturing = new Set(captures.values())
  const currentDrag = drag.current
  const target = currentDrag?.op === 'move' && currentDrag.target && lookup(currentDrag.target.id)
  const dest =
    currentDrag && target && !isFrame(target) && changes.size
      ? dropTarget(all.cards, target, currentDrag.ids, p.locks)
      : ''
  const selectedCard = p.selected.length === 1 ? lookup(p.selected[0]) : undefined
  const lockOwner = selectedCard && p.locks.get(selectedCard.id)
  // Undo or a board refresh can reinstate a lock during a gesture. Discard
  // any now-stale preview before the next paint or keyboard commit.
  useLayoutEffect(() => {
    const d = drag.current
    const blocked = (id: string) => !raw.has(id) || isLocked(raw.get(id)!, p.locks)
    if ((d?.target && [...d.ids].some(blocked)) || (keyDraft.current && blocked(keyDraft.current.id))) {
      cancelAnimationFrame(frame.current)
      keyDraft.current = null
      if (d) d.op = 'idle'
      skipGripClick.current = true
      preview(new Map())
    }
    if (entry && blocked(entry)) setEntry(undefined)
  }, [raw, p.locks, entry])
  const resizing = drag.current?.op === 'resize' || !!keyDraft.current
  useEffect(() => {
    if (entry && entry !== selectedCard?.id) setEntry(undefined)
  }, [entry, selectedCard?.id])
  useLayoutEffect(() => {
    pinned.current = selectedCard
    moveControls()
  })
  return (
    <>
      <div
        ref={host}
        className={'surface ' + p.tool}
        onPointerDown={(ev) => start(ev)}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onDoubleClick={(ev) => {
          if (interactive(ev.target) || (ev.target as HTMLElement).closest('.tile,.wire')) return
          p.empty(point(ev.clientX, ev.clientY))
        }}
      >
        <div ref={world} className="world">
          <svg width="1" height="1" className="wires">
            {all.edges.map((e) => {
              const a = lookup(e.from),
                b = lookup(e.to)
              if (
                !a ||
                !b ||
                Math.max(a.x + a.w, b.x + b.w) < clipRect.l ||
                Math.min(a.x, b.x) > clipRect.r ||
                Math.min(a.y, b.y) > clipRect.b ||
                Math.max(a.y + a.h, b.y + b.h) < clipRect.t
              )
                return null
              return <Wire key={e.id} e={e} a={a} b={b} edge={p.edge} />
            })}
          </svg>
          {visible.map((original) => {
            const c = lookup(original.id)!,
              inherited = p.locks.get(c.id),
              sel = selected.has(c.id),
              group = isFrame(c) && !p.map,
              axis = isAxis(c) && !p.map,
              paint = appearanceProps(c)
            return (
              <article
                key={c.id}
                data-kind={c.kind}
                data-card-style={paint['data-card-style']}
                aria-label={titleOfCard(c)}
                className={
                  'tile ' +
                  c.kind +
                  (sel ? ' selected' : '') +
                  (c.locked ? ' isLocked' : '') +
                  (group
                    ? ' frame' + (c.meta?.folded ? ' folded' : '') + (dest === c.id ? ' receiving' : '')
                    : '') +
                  (capturing.has(c.id) ? ' capturing' : '') +
                  (captures.has(c.id) ? ' captureTarget' : '') +
                  (releases.has(c.id) ? ' releaseTarget' : '') +
                  (axis ? ' axisCard' : '') +
                  (p.map
                    ? ' mapCard' + (p.mapLayout && !p.mapLayout.matches.has(c.id) ? ' mapContext' : '')
                    : '') +
                  (c.meta?.cover ? ' hero' : '') +
                  (c.color ? ' tinted' : '') +
                  (c.meta?.legacyText ? ' legacyText' : '')
                }
                style={{
                  ...paint.style,
                  width: c.w,
                  height: c.h,
                  ...(group && sel
                    ? { left: c.x, top: c.y }
                    : { transform: 'translate(' + c.x + 'px,' + c.y + 'px)' }),
                  backgroundColor: axis ? 'transparent' : undefined,
                }}
                onPointerDown={(ev) => start(ev, c)}
                onContextMenu={(ev) => {
                  if (interactive(ev.target)) return
                  ev.preventDefault()
                  p.select([c.id])
                  p.edit(c.id)
                }}
                onDoubleClick={(ev) => {
                  ev.stopPropagation()
                  if (!interactive(ev.target)) p.edit(c.id)
                }}
              >
                <div className="face">
                  {p.map ? (
                    <MapFace c={c} open={() => p.open(c.id)} />
                  ) : group ? (
                    <GroupHeader c={c} count={all.children.get(c.id)?.length || 0} action={p.action} />
                  ) : c.kind === 'timeline' && !p.map && !axis ? (
                    <TimelineFace c={c} change={(v) => p.change(c.id, v)} edit={() => p.edit(c.id)} />
                  ) : (
                    <Face
                      c={c}
                      quote={p.quote}
                      map={p.map}
                      change={(v) => p.change(c.id, v)}
                      open={() => p.open(c.id)}
                    />
                  )}
                </div>
                {captures.has(c.id) && (
                  <span className="capturePlus" aria-hidden="true">
                    <Plus size={16} />
                  </span>
                )}
                {releases.has(c.id) && (
                  <span className="capturePlus releaseMinus" aria-hidden="true">
                    <Minus size={16} />
                  </span>
                )}
                {inherited ? (
                  <button
                    type="button"
                    className="lockBadge inheritedLock"
                    aria-label={lockedByGroup(inherited) + ' Show group.'}
                    title={lockedByGroup(inherited) + ' Show group.'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      p.action('Reveal', inherited.id)
                    }}
                  >
                    <Lock size={13} />
                  </button>
                ) : (
                  c.locked && <LockBadge />
                )}
                {p.map && p.mapLayout?.expandable && all.children.has(c.id) && (
                  <button
                    className="collapse"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => p.change(c.id, { collapsed: !c.collapsed })}
                    title={c.collapsed ? 'Expand branch' : 'Collapse branch'}
                  >
                    {c.collapsed ? <ChevronRight /> : <ChevronDown />}
                  </button>
                )}
                {p.tool === 'select' && canResize(c, p.map, p.locks) && (
                  <button
                    type="button"
                    className="grip"
                    aria-label={'Resize ' + titleOfCard(c)}
                    title="Drag to resize · Click for dimensions · Arrow keys to adjust"
                    aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
                    onPointerDown={(ev) => start(ev, c, true)}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => keyboardResize(e, c)}
                    onKeyUp={(e) => {
                      if (e.key.startsWith('Arrow')) finishKeyboard()
                    }}
                    onBlur={finishKeyboard}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (e.detail === 0 || !skipGripClick.current) {
                        if (!sel || p.selected.length !== 1) p.select([c.id])
                        setEntry(c.id)
                      }
                    }}
                  >
                    <span>
                      <MoveDiagonal2 size={15} strokeWidth={2.4} />
                    </span>
                  </button>
                )}
              </article>
            )
          })}
          {marquee && (
            <div
              className="marquee"
              style={{
                left: marquee.l,
                top: marquee.t,
                width: marquee.r - marquee.l,
                height: marquee.b - marquee.t,
              }}
            />
          )}
        </div>
        {selectedCard && (
          <div
            ref={controls}
            className="tileTools"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {entry === selectedCard.id && canResize(selectedCard, p.map, p.locks) ? (
              <SizeEntry
                c={selectedCard}
                minimum={minimumSize(selectedCard, p.map, allCards)}
                releasing={
                  !p.map && isFrame(selectedCard)
                    ? (size) => releaseTargets(allCards, selectedCard, size, p.locks).length
                    : undefined
                }
                apply={(size) => {
                  if (size)
                    commitSize(
                      selectedCard.id,
                      resizePatch(
                        selectedCard,
                        size,
                        minimumSize(selectedCard, p.map, allCards),
                        p.map,
                        p.locks,
                      ),
                    )
                  setEntry(undefined)
                }}
              />
            ) : releases.size > 0 ? (
              <span role="status" className="captureStatus releaseStatus">
                <Minus size={16} />
                {releases.size} {releases.size === 1 ? 'card leaves' : 'cards leave'} group
                {captures.size > 0 && (
                  <>
                    {' '}
                    · {captures.size} {captures.size === 1 ? 'joins' : 'join'}
                  </>
                )}
              </span>
            ) : captures.size > 0 ? (
              <span role="status" className="captureStatus">
                <Plus size={16} /> Release to add {captures.size} {captures.size === 1 ? 'card' : 'cards'}
              </span>
            ) : resizing && changes.has(selectedCard.id) ? (
              <span className="captureStatus resizeReadout" role="status">
                <Scaling size={15} />
                {Math.round(selectedCard.w)} × {Math.round(selectedCard.h)} px
              </span>
            ) : (
              <>
                {canResize(selectedCard, p.map, p.locks) && (
                  <button title="Resize" aria-label="Resize card" onClick={() => setEntry(selectedCard.id)}>
                    <Scaling size={16} />
                  </button>
                )}
                {(
                  [
                    ['Edit', Pencil],
                    ['Style', Palette],
                    ['Add child', Plus],
                    ['Connect', Link2],
                    ['Duplicate', Copy],
                    [
                      lockOwner ? 'Reveal' : selectedCard.locked ? 'Unlock' : 'Lock',
                      lockOwner || !selectedCard.locked ? Lock : Unlock,
                    ],
                    ['Delete', Trash2],
                  ] as const
                ).map(([k, I]) => (
                  <button
                    key={k}
                    title={k === 'Reveal' && lockOwner ? lockedByGroup(lockOwner) + ' Show group.' : k}
                    disabled={
                      k === 'Style'
                        ? raw.get(selectedCard.id)?.locked
                        : isLocked(selectedCard, p.locks) && (k === 'Delete' || k === 'Add child')
                    }
                    onClick={(e) => {
                      e.stopPropagation()
                      p.action(k, k === 'Reveal' && lockOwner ? lockOwner.id : selectedCard.id)
                    }}
                  >
                    <I size={16} />
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
      <div className="zoom dock">
        <button aria-label="Zoom out" onClick={() => zoomTo(camera.current.z / 1.2)}>
          <Minus />
        </button>
        <button className="percent" title="Actual size" onClick={() => zoomTo(1)}>
          {zoom}%
        </button>
        <button aria-label="Zoom in" onClick={() => zoomTo(camera.current.z * 1.2)}>
          <Plus />
        </button>
        <i />
        <button title="Fit to screen" onClick={() => fit()}>
          <Scan />
        </button>
      </div>
    </>
  )
})
const titleOfCard = (c: Card) => c.title || c.body.slice(0, 35) || c.kind

function SizeEntry({
  c,
  minimum,
  apply,
  releasing,
}: {
  c: Card
  minimum: Size
  apply: (size?: Size) => void
  releasing?: (size: Size) => number
}) {
  const [leaving, setLeaving] = useState(0)
  function readSize(form: HTMLFormElement) {
    const values = new FormData(form)
    // Do not round an untouched fractional edge past a member on a legacy board.
    const read = (k: keyof Size) => {
      const n = Number(values.get(k))
      return n === Math.round(c[k]) ? c[k] : n
    }
    return { w: read('w'), h: read('h') }
  }
  return (
    <form
      className="sizeEntry"
      aria-label="Card dimensions"
      onInput={(e) => {
        if (releasing)
          setLeaving(e.currentTarget.matches(':valid') ? releasing(readSize(e.currentTarget)) : 0)
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          apply()
        }
      }}
      onSubmit={(e) => {
        e.preventDefault()
        apply(readSize(e.currentTarget))
      }}
    >
      {(['w', 'h'] as const).map((k) => (
        <label key={k}>
          {k.toUpperCase()}
          <input
            type="number"
            name={k}
            required
            inputMode="numeric"
            aria-label={k === 'w' ? 'Width in pixels' : 'Height in pixels'}
            autoFocus={k === 'w'}
            onFocus={(e) => e.target.select()}
            min={Math.min(minimum[k], Math.round(c[k]))}
            max={Math.max(sizeLimit, Math.ceil(c[k]))}
            step={1}
            defaultValue={Math.round(c[k])}
          />
        </label>
      ))}
      {leaving > 0 && (
        <span className="captureStatus releaseStatus" role="status">
          <Minus size={16} />
          {leaving} {leaving === 1 ? 'card leaves' : 'cards leave'} group
        </span>
      )}
      <button type="submit" title="Apply size" aria-label="Apply size">
        <Check size={17} />
      </button>
      <button type="button" title="Cancel" aria-label="Cancel resize" onClick={() => apply()}>
        <X size={17} />
      </button>
    </form>
  )
}
