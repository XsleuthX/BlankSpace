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
} from 'lucide-react'
import { type Edge, type Card, type Point, bounds, clip, tree, isAxis } from './model'
import { canvasLayout, isFrame, moving, dropTarget } from './groups'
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
  edges: Edge[]
  map: boolean
  tool: Tool
  selected: string[]
  select: (ids: string[]) => void
  edit: (id: string) => void
  open: (id: string) => void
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
  op: 'move' | 'resize' | 'pan' | 'box' | 'pinch'
  sx: number
  sy: number
  dx: number
  dy: number
  cx: number
  cy: number
  zoom: number
  dist: number
  target?: Card
  ids: Set<string>
  before: string[]
}
function listRect(c: Card, rect: { l: number; r: number; t: number; b: number }) {
  return c.x + c.w >= rect.l && c.x <= rect.r && c.y + c.h >= rect.t && c.y <= rect.b
}
export const Surface = forwardRef<Camera, Args>(function Surface(p, ref) {
  const controls = useRef<HTMLDivElement>(null),
    pinned = useRef<Card | undefined>(undefined)
  const host = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null),
    camera = useRef({ x: 0, y: 0, z: 1 }),
    drag = useRef<Drag | null>(null)
  const points = useRef(new Map<number, Point>()),
    space = useRef(false)
  const [changes, preview] = useState(new Map<string, Partial<Card>>()),
    [marquee, box] = useState<any>(null)
  const [zoom, percent] = useState(100),
    [clipRect, setRect] = useState({ l: -1000, r: 2000, t: -1000, b: 2000 })
  const all = useMemo(
    () => (p.map ? tree(p.cards, p.edges) : canvasLayout(p.cards, p.edges)),
    [p.cards, p.edges, p.map],
  )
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
      min = small ? 118 : 80
    bar.hidden = x + w < 0 || x > el.clientWidth || y + h < 0 || y > el.clientHeight
    if (bar.hidden) return
    const above = y - bar.offsetHeight - 13
    const left = clip(
      x + w * 0.5 - bar.offsetWidth * 0.5,
      small ? 7 : 83,
      el.clientWidth - bar.offsetWidth - 8,
    )
    const top = clip(above < min && y + h + 12 < max ? y + h + 12 : above, min, max)
    bar.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)'
  }
  function draw(recalc = false) {
    const el = host.current
    if (!el || !world.current) return
    const { x, y, z } = camera.current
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
      top = small ? 98 : 99,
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
    fit()
    return () => {
      clearTimeout(timer.current)
      cancelAnimationFrame(frame.current)
    }
  }, [p.map])
  useEffect(() => {
    const el = host.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect(),
        cam = camera.current
      if (e.shiftKey || (Math.abs(e.deltaX) > 0 && !e.ctrlKey)) {
        cam.x -= e.deltaX || e.deltaY
        cam.y -= e.deltaX ? e.deltaY : 0
        draw()
      } else zoomTo(cam.z * Math.exp(-clip(e.deltaY, -150, 150) * 0.002), e.clientX - r.x, e.clientY - r.y)
    }
    const down = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test((e.target as HTMLElement).tagName)
      ) {
        space.current = true
        e.preventDefault()
      }
    }
    const up = () => {
      space.current = false
    }
    const resize = () => draw(true)
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  const start = (ev: React.PointerEvent, c?: Card, resize = false) => {
    if (ev.button > 1) return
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
        const ids = add
          ? selected.has(c.id)
            ? p.selected.filter((k) => k !== c.id)
            : [...p.selected, c.id]
          : selected.has(c.id)
            ? p.selected
            : [c.id]
        p.select(ids)
        if (!c.locked && !p.map && ids.includes(c.id)) {
          d.op = resize ? 'resize' : 'move'
          d.target = c
          d.ids = resize ? new Set(ids) : moving(p.cards, ids)
        } else if (p.map && !add) p.select([c.id])
      }
    }
    drag.current = d
  }
  function patches(d: Drag) {
    const m = new Map<string, Partial<Card>>()
    if (d.op === 'resize' && d.target) {
      const c = d.target
      m.set(c.id, {
        w: Math.max(c.kind === 'timeline' ? 460 : isFrame(c) ? 240 : 145, c.w + d.dx / d.zoom),
        h: Math.max(c.kind === 'timeline' ? 220 : isFrame(c) ? 100 : 80, c.h + d.dy / d.zoom),
      })
    }
    if (d.op === 'move')
      for (const id of d.ids) {
        const c = raw.get(id)
        if (c && !c.locked) m.set(id, { x: c.x + d.dx / d.zoom, y: c.y + d.dy / d.zoom })
      }
    return m
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || !points.current.has(e.pointerId)) return
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    d.dx = e.clientX - d.sx
    d.dy = e.clientY - d.sy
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
    frame.current = requestAnimationFrame(() => preview(patches(d)))
  }
  function finish(ev: React.PointerEvent) {
    points.current.delete(ev.pointerId)
    const d = drag.current
    if (!d) return
    drag.current = null
    cancelAnimationFrame(frame.current)
    if (
      (d.op === 'move' || d.op === 'resize') &&
      Math.abs(d.dx) + Math.abs(d.dy) > 2 &&
      ev.type !== 'pointercancel'
    )
      p.commit(patches(d), d.op === 'resize')
    preview(new Map())
    box(null)
  }
  const lookup = (id: string) => {
    const c = base.get(id)
    return c && changes.has(id) ? { ...c, ...changes.get(id) } : c
  }
  const dest =
    drag.current?.op === 'move' && drag.current.target && changes.size
      ? dropTarget(all.cards, lookup(drag.current.target.id)!, drag.current.ids)
      : ''
  const selectedCard = p.selected.length === 1 ? lookup(p.selected[0]) : undefined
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
        onDoubleClick={(ev) => {
          if ((ev.target as HTMLElement).closest('.tile,.wire')) return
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
              sel = selected.has(c.id),
              group = isFrame(c) && !p.map,
              axis = isAxis(c) && !p.map
            return (
              <article
                key={c.id}
                data-kind={c.kind}
                aria-label={titleOfCard(c)}
                className={
                  'tile ' +
                  c.kind +
                  (sel ? ' selected' : '') +
                  (group
                    ? ' frame' + (c.meta?.folded ? ' folded' : '') + (dest === c.id ? ' receiving' : '')
                    : '') +
                  (axis ? ' axisCard' : '') +
                  (p.map ? ' mapCard' : '') +
                  (c.meta?.cover ? ' hero' : '') +
                  (c.color ? ' tinted' : '') +
                  (c.meta?.legacyText ? ' legacyText' : '')
                }
                style={{
                  width: c.w,
                  height: c.h,
                  transform: 'translate(' + c.x + 'px,' + c.y + 'px)',
                  backgroundColor: group ? (c.color || '#8265db') + '10' : axis ? 'transparent' : c.color,
                  color: !group && typeof c.meta?.textColor === 'string' ? c.meta.textColor : undefined,
                  borderColor: group ? c.color : undefined,
                }}
                onPointerDown={(ev) => start(ev, c)}
                onContextMenu={(ev) => {
                  ev.preventDefault()
                  p.select([c.id])
                  p.edit(c.id)
                }}
                onDoubleClick={(ev) => {
                  ev.stopPropagation()
                  p.edit(c.id)
                }}
              >
                <div className="face">
                  {group ? (
                    <GroupHeader c={c} count={all.children.get(c.id)?.length || 0} action={p.action} />
                  ) : c.kind === 'timeline' && !p.map && !axis ? (
                    <TimelineFace c={c} change={(v) => p.change(c.id, v)} edit={() => p.edit(c.id)} />
                  ) : (
                    <Face c={c} map={p.map} change={(v) => p.change(c.id, v)} open={() => p.open(c.id)} />
                  )}
                </div>
                {c.locked && <LockBadge />}
                {p.map && all.children.has(c.id) && (
                  <button
                    className="collapse"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => p.change(c.id, { collapsed: !c.collapsed })}
                    title={c.collapsed ? 'Expand branch' : 'Collapse branch'}
                  >
                    {c.collapsed ? <ChevronRight /> : <ChevronDown />}
                  </button>
                )}
                {sel && !c.locked && !p.map && !axis && !(group && c.meta?.folded) && (
                  <b className="grip" onPointerDown={(ev) => start(ev, c, true)} />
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
            {(
              [
                ['Edit', Pencil],
                ['Add child', Plus],
                ['Connect', Link2],
                ['Duplicate', Copy],
                [selectedCard.locked ? 'Unlock' : 'Lock', selectedCard.locked ? Unlock : Lock],
                ['Delete', Trash2],
              ] as const
            ).map(([k, I]) => (
              <button
                key={k}
                title={k}
                onClick={(e) => {
                  e.stopPropagation()
                  p.action(k, selectedCard.id)
                }}
              >
                <I size={16} />
              </button>
            ))}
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
