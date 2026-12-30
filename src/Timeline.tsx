import { Other } from './OtherOptions'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import {
  ArrowDown,
  MoveHorizontal,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  History,
  Link2,
  ListOrdered,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { type Board, type Card, clip, titleOf, web } from './model'
import {
  addEvent,
  addTimedCards,
  atFraction,
  changeRate,
  chronological,
  colors,
  modes,
  moveEvent,
  quickEvent,
  localTrackX,
  trackFraction,
  railInset,
  orderEvents,
  spacingOf,
  setSpacing,
  type Spacing,
  position,
  rates,
  sourceTimecode,
  switchMode,
  timedSelection,
  timelineOf,
  timelinePatch,
  timelineScale,
  type Timeline,
  type Mode,
  type Milestone,
} from './timeline.ts'
import './timeline.css'

type Base = { c: Card; change: (p: Partial<Card>, field?: string) => void }
const glyphs = { history: History, project: CalendarDays, media: Clock3 }
const prompts = {
  history: '1965, 44 BCE or 1965-08-09',
  project: 'YYYY-MM-DD',
  media: '00:00:12:08, 01:20.5 or 12.5',
}
const eventName = (e: Milestone) => e.title.trim() || 'Untitled event'
const stamp = (e: Milestone, t: Timeline) =>
  !e.when ? 'Unscheduled' : position(e.when, t.mode, t.fps) == null ? 'Check time' : e.when

// Focus is local UI state. Selecting a marker should not create a history entry.
const focusIds = new Map<string, string>()
const listeners = new Set<() => void>()
function listen(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function select(cardId: string, id: string) {
  focusIds.set(cardId, id)
  for (const fn of listeners) fn()
}
function useTimeline(c: Card, change: Base['change'], cards?: Card[]) {
  const t = useMemo(() => timelineOf(c, cards), [c, cards])
  const id = useSyncExternalStore(
    listen,
    () => focusIds.get(c.id),
    () => undefined,
  )
  const active = t.events.find((e) => e.id === id) || t.events[0]
  function save(next: Timeline, field?: string) {
    if (!c.locked) change(timelinePatch(c, next), field)
  }
  function add(ratio?: number) {
    if (c.locked) return
    const { timeline, event } = addEvent(t, ratio)
    select(c.id, event.id)
    save(timeline)
  }
  return { t, active, save, add }
}

// Stagger label boxes, leaving each dot at its true position even for identical dates.
function anchors(points: ReturnType<typeof timelineScale>['points'], width: number) {
  const placed = points.map(({ event, fraction }, i) => ({
    event,
    dot: railInset + fraction * (width - 2 * railInset),
    label: 0,
    top: event.lane ? event.lane === 'above' : i % 2 === 0,
  }))
  for (const top of [true, false]) {
    const row = placed.filter((m) => m.top === top)
    for (let i = 0; i < row.length; i++) {
      const m = row[i]
      m.label = Math.max(i === 0 ? 74 : row[i - 1].label + 145, m.dot)
    }
    for (let i = row.length - 1; i >= 0; i--)
      row[i].label = Math.min(row[i].label, i === row.length - 1 ? width - 74 : row[i + 1].label - 145)
  }
  return placed
}

type Drag = {
  id: string
  pointer: number
  button: HTMLButtonElement
  downX: number
  clientX: number
  grab: number
  moved: boolean
  tolerance: number
}
export function TimelineFace({ c, change, edit }: Base & { edit: () => void }) {
  const { t, active, save } = useTimeline(c, change)
  const { points, split } = useMemo(() => timelineScale(t), [t])
  const scroll = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLDivElement>(null)
  const gesture = useRef<Drag | null>(null)
  const frame = useRef(0)
  const dropped = useRef('')
  const [preview, setPreview] = useState<{ id: string; ratio: number } | null>(null)
  const above = points.filter(({ event }, i) => (event.lane ? event.lane === 'above' : i % 2 === 0)).length
  const width = Math.max(c.w - 34, Math.max(above, points.length - above) * 156, 246)
  const trackWidth = width - railInset * 2
  const resting = useMemo(() => anchors(points, width), [points, width])
  const retime = t.proportional && t.retime
  // Keep stable keyed controls and label lanes while crossing other markers.
  // Only the dragged dot, connector and label move until pointer-up.
  const marks = preview
    ? resting.map((m) => {
        if (m.event.id !== preview.id) return m
        const dot = railInset + preview.ratio * trackWidth
        const label = clip(m.label + dot - m.dot, 72, width - 72)
        const event = retime ? { ...m.event, when: atFraction(t, preview.ratio, m.event.when) } : m.event
        return { ...m, dot, label, event }
      })
    : resting
  const Icon = glyphs[t.mode]
  const long = width > c.w - 32
  useEffect(() => {
    if (dropped.current === active?.id) {
      dropped.current = ''
      return
    }
    const el = scroll.current,
      m = resting.find((m) => m.event.id === active?.id)
    if (!el || !m) return
    const x = m.label - el.scrollLeft
    if (x < 70 || x > el.clientWidth - 70) el.scrollLeft = m.label - el.clientWidth / 2
  }, [active?.id, c.w, t.proportional])
  const open = (id: string) => {
    select(c.id, id)
    edit()
  }
  const create = (ratio?: number) => {
    if (c.locked || gesture.current) return
    const { timeline, event } = retime && ratio != null ? addEvent(t, ratio) : quickEvent(t, ratio)
    select(c.id, event.id)
    save(timeline)
  }
  function stop() {
    const g = gesture.current
    gesture.current = null
    cancelAnimationFrame(frame.current)
    frame.current = 0
    if (g?.button.hasPointerCapture(g.pointer)) g.button.releasePointerCapture(g.pointer)
    setPreview(null)
  }
  useEffect(() => {
    // A cancelled gesture must never commit its preview or consume Undo.
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gesture.current) {
        e.preventDefault()
        e.stopPropagation()
        stop()
      }
    }
    const hidden = () => {
      if (document.hidden && gesture.current) stop()
    }
    const blur = () => {
      if (gesture.current) stop()
    }
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', escape, true)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', escape, true)
      document.removeEventListener('visibilitychange', hidden)
      if (gesture.current) stop()
    }
  }, [c.id, c.meta, c.locked, width])
  // Read current geometry on each frame so canvas zoom, page offsets and a
  // horizontally scrolled track never turn into movement of the wrong size.
  function fraction(g: Drag) {
    return trackFraction(
      localTrackX(g.clientX, rail.current!.getBoundingClientRect(), width),
      width,
      g.grab,
    )
  }
  function follow() {
    frame.current = 0
    const g = gesture.current,
      el = scroll.current
    if (!g?.moved || !rail.current || !el) return
    if (long) {
      const r = el.getBoundingClientRect()
      const edge = Math.min(32, r.width / 6)
      const delta =
        g.clientX < r.left + edge
          ? g.clientX - r.left - edge
          : g.clientX > r.right - edge
            ? g.clientX - r.right + edge
            : 0
      if (delta) {
        const before = el.scrollLeft
        el.scrollLeft += clip(delta * 0.45, -18, 18)
        if (el.scrollLeft !== before) frame.current = requestAnimationFrame(follow)
      }
    }
    setPreview({ id: g.id, ratio: fraction(g) })
  }
  function cancel(e: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.pointer === e.pointerId) stop()
  }
  const handlers = (event: Milestone, dot: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !rail.current || gesture.current || !e.isPrimary) return
      const x = localTrackX(e.clientX, rail.current.getBoundingClientRect(), width)
      gesture.current = {
        id: event.id,
        pointer: e.pointerId,
        button: e.currentTarget,
        downX: e.clientX,
        clientX: e.clientX,
        grab: x - dot,
        moved: false,
        tolerance: e.pointerType === 'touch' ? 4 : 1,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const g = gesture.current
      if (!g || g.pointer !== e.pointerId || g.id !== event.id || c.locked) return
      if (!g.moved && Math.abs(e.clientX - g.downX) < g.tolerance) return
      g.moved = true
      g.clientX = e.clientX
      if (!frame.current) frame.current = requestAnimationFrame(follow)
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      const g = gesture.current
      if (!g || g.pointer !== e.pointerId || g.id !== event.id || !rail.current) return
      g.clientX = e.clientX
      const ratio = fraction(g)
      const moved = g.moved || Math.abs(e.clientX - g.downX) >= g.tolerance
      stop()
      if (!moved) return open(event.id)
      if (c.locked) return
      if (active?.id !== event.id) dropped.current = event.id
      select(c.id, event.id)
      const next = moveEvent(t, event.id, ratio)
      if (next !== t) save(next)
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (c.locked || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      const direction = e.key === 'ArrowRight' ? 1 : -1
      const at =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? 1
            : trackFraction(dot + direction * (e.shiftKey ? 12 : 1), width)
      select(c.id, event.id)
      save(moveEvent(t, event.id, at))
    },
    onClick: (e: React.MouseEvent) => {
      if (!e.detail) open(event.id)
    },
    onDoubleClick: (e: React.MouseEvent) => e.stopPropagation(),
  })
  if (c.w < 246 || c.h < 184)
    return (
      <div className="tlCompact">
        <Icon size={16} />
        <b>{c.title || 'Timeline'}</b>
        <span>
          {modes[t.mode]} · {marks.length} events
        </span>
        <div>
          {marks.slice(0, 15).map((m) => (
            <i key={m.event.id} style={{ background: m.event.color }} />
          ))}
        </div>
      </div>
    )
  return (
    <section className="tlFace">
      <div className="tlHead">
        <Icon size={17} />
        <b>{c.title || 'Timeline'}</b>
        <span>
          {modes[t.mode]} · {marks.length}
        </span>
        <div onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          {long &&
            ([-1, 1] as const).map((d) => (
              <button
                key={d}
                aria-label={d < 0 ? 'Scroll earlier' : 'Scroll later'}
                onClick={() => scroll.current?.scrollBy({ left: d * (c.w - 90), behavior: 'smooth' })}
              >
                {d < 0 ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
              </button>
            ))}
          <button title="Edit timeline" aria-label="Edit timeline" onClick={edit}>
            <Pencil size={14} />
          </button>
        </div>
      </div>
      <div
        className="tlScroll"
        ref={scroll}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerMove={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onPointerCancel={(e) => e.stopPropagation()}
      >
        <div
          className="tlRail"
          ref={rail}
          style={{ width }}
          onDoubleClick={(e) => {
            e.stopPropagation()
            const r = e.currentTarget.getBoundingClientRect()
            create(trackFraction(localTrackX(e.clientX, r, width), width))
          }}
        >
          <div className="tlLine" />
          {split < 1 && <div className="tlUnscheduled" style={{ left: 24 + split * (width - 48) }} />}
          {!marks.length && (
            <button className="tlEmpty" disabled={c.locked} onClick={() => create()}>
              <Plus size={15} /> Add first event
            </button>
          )}
          <svg
            className="tlStems"
            width={width}
            height="100%"
            viewBox={'0 0 ' + width + ' 100'}
            preserveAspectRatio="none"
            aria-hidden
          >
            {marks.map(({ dot, label, top, event: e }) => (
              <path
                key={e.id}
                d={'M' + dot + ' 50 L' + label + (top ? ' 35' : ' 65')}
                stroke={e.color}
                strokeWidth={1.4}
              />
            ))}
          </svg>
          {marks.map(({ event: e, top, dot, label }) => (
            <div
              key={e.id}
              className={
                'tlMark' + (active?.id === e.id ? ' chosen' : '') + (preview?.id === e.id ? ' moving' : '')
              }
              data-event-id={e.id}
            >
              <button
                {...handlers(e, dot)}
                className="tlDot"
                aria-label={'Edit ' + eventName(e)}
                title={
                  eventName(e) +
                  ' · ' +
                  (retime ? 'Drag to change time' : 'Drag to move') +
                  ' · Click to edit'
                }
                style={{ left: dot, color: e.color }}
              >
                <i />
              </button>
              <button
                {...handlers(e, dot)}
                className={'tlLabel ' + (top ? 'above' : 'below')}
                style={{ left: label }}
                title={[
                  e.when,
                  e.title,
                  e.detail,
                  retime ? 'Drag to change time' : 'Drag to move',
                  'Click to edit',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                <small>
                  <i style={{ background: e.color }} />
                  {stamp(e, t)}
                  {e.cardIds.length > 0 && (
                    <>
                      <Link2 size={11} />
                      {e.cardIds.length}
                    </>
                  )}
                </small>
                <strong>{eventName(e)}</strong>
              </button>
            </div>
          ))}
          {preview && (
            <div
              className="tlPreview"
              aria-hidden
              style={{ left: railInset + preview.ratio * trackWidth }}
            />
          )}
        </div>
      </div>
      {c.h >= 220 && (
        <div
          className="tlFoot"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {c.locked ? (
            <span>Locked</span>
          ) : (
            <>
              <span className="tlDragHint">
                <MoveHorizontal size={15} />
                {retime ? 'Drag to retime' : 'Drag freely'}
              </span>
              {c.w > 360 && (
                <span title={active?.detail}>
                  {preview
                    ? retime
                      ? 'Release to change time'
                      : 'Time stays fixed'
                    : active?.detail || 'Click to edit · Double-click the line to add'}
                </span>
              )}
            </>
          )}
          {!c.locked && (
            <button title="Place a marker now and fill in details later" onClick={() => create()}>
              <Plus size={14} />
              Event
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export function TimelineEditor({
  c,
  b,
  change,
  action,
}: Base & { b: Board; action: (name: string, id: string) => void }) {
  const { t, active: e, save, add } = useTimeline(c, change, b.cards)
  const [query, search] = useState('')
  const available = useMemo(() => timedSelection(t, b.cards), [t, b.cards])
  const title = useRef<HTMLInputElement>(null)
  const list = t.proportional ? chronological(t) : t.events
  const current = list.indexOf(e)
  const candidates = b.cards.filter((n) => n.id !== c.id && !e?.cardIds.includes(n.id))
  const matches = candidates.filter(
    (n) => !query || [titleOf(n), n.kind, n.body].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const update = (patch: Partial<Milestone>, field?: string) =>
    save(
      { ...t, events: t.events.map((a) => (a.id === e.id ? { ...a, ...patch } : a)) },
      field && e.id + field,
    )
  const move = (by: number) => {
    const events = list.slice()
    events.splice(current, 1)
    events.splice(current + by, 0, e)
    save(orderEvents(t, events))
  }
  useEffect(() => {
    search('')
    if (e && !e.title) title.current?.focus()
  }, [e?.id])
  if (c.meta?.direction)
    return (
      <section className="tlEditor">
        <b>{list.length} legacy markers</b>
        <small>Keep the marker order and linked groups in an editable timeline. Dates start blank.</small>
        <button className="control" onClick={() => save(t)}>
          Upgrade timeline
        </button>
      </section>
    )
  const invalid = !!e?.when && position(e.when, t.mode, t.fps) == null
  const append = t.events.length > 0 && !available.replace
  return (
    <section className="tlEditor">
      <div className="tlModes">
        {(Object.keys(modes) as Mode[]).map((m) => {
          const Icon = glyphs[m]
          return (
            <button key={m} aria-pressed={t.mode === m} onClick={() => save(switchMode(t, m))}>
              <Icon size={14} />
              {modes[m]}
            </button>
          )
        })}
      </div>
      <Other>
        {' '}
        <div className="tlSettings">
          <select
            aria-label="Timeline spacing"
            value={spacingOf(t)}
            onChange={(ev) => save(setSpacing(t, ev.target.value as Spacing))}
          >
            <option value="free">Free placement</option>
            <option value="equal">Equal spacing</option>
            <option value="proportional">Proportional</option>
          </select>
          {t.mode === 'media' && (
            <select
              aria-label="Frame rate"
              value={t.fps}
              onChange={(ev) => save(changeRate(t, +ev.target.value))}
            >
              {rates.map((r) => (
                <option value={r} key={r}>
                  {r} fps
                </option>
              ))}
            </select>
          )}
          <button
            disabled={!list.length || t.proportional}
            title="Sort by date or time"
            onClick={() => save(orderEvents(t, chronological(t)))}
          >
            <ListOrdered size={16} />
            Sort
          </button>
        </div>
        {t.proportional && (
          <label className="tlRetime">
            <input
              type="checkbox"
              checked={t.retime}
              onChange={(ev) => save({ ...t, retime: ev.target.checked })}
            />
            {t.mode === 'media' ? 'Change timecodes when dragging' : 'Change dates when dragging'}
          </label>
        )}
      </Other>{' '}
      <small className="tlHelp">
        {t.retime
          ? 'Dragging now changes the event time.'
          : 'Drag a dot or label freely. Its date or time stays fixed.'}
      </small>
      {available.total > 0 && (
        <div className="tlSources">
          {available.batch.length ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const { timeline, added } = addTimedCards(t, b.cards)
                  if (!added.length || c.locked) return
                  select(c.id, added[0].id)
                  save(timeline)
                }}
              >
                <MapPin size={15} />
                {append ? 'Append' : 'Use'} {available.batch.length}
                {available.available > available.batch.length
                  ? ' of ' + available.available
                  : ''} timed {available.available === 1 ? 'card' : 'cards'}
              </button>
              <small>
                {available.replace
                  ? 'Replaces the three sample events. '
                  : append
                    ? 'Keeps your existing events. '
                    : ''}
                {t.mode !== 'media' ? 'Switches to Media. ' : ''}
                Quotes and clips use their source start times.
              </small>
            </>
          ) : (
            <small role="status">
              <Check size={14} /> All timed quotes and clips are linked.
            </small>
          )}
        </div>
      )}
      <div className="tlEvents">
        <div className="tlTools">
          <b>Events · {list.length}</b>
          <button onClick={() => add()}>
            <Plus size={16} />
            Add event
          </button>
        </div>
        {e && (
          <>
            <div className="tlSelect">
              <button
                aria-label="Previous event"
                disabled={!current}
                onClick={() => select(c.id, list[current - 1].id)}
              >
                <ChevronLeft size={17} />
              </button>
              <select
                aria-label="Active event"
                value={e.id}
                onChange={(ev) => select(c.id, ev.target.value)}
              >
                {list.map((a, i) => (
                  <option key={a.id} value={a.id}>
                    {i + 1}. {stamp(a, t)} · {eventName(a)}
                  </option>
                ))}
              </select>
              <button
                aria-label="Next event"
                disabled={current >= list.length - 1}
                onClick={() => select(c.id, list[current + 1].id)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <label>
              Event title
              <input
                placeholder="Name this event"
                ref={title}
                value={e.title}
                onChange={(ev) => update({ title: ev.target.value }, 'title')}
              />
            </label>
            <label>
              {t.mode === 'media' ? 'Timecode' : t.mode === 'history' ? 'Year or date' : 'Project date'}
              <input
                type={t.mode === 'project' ? 'date' : 'text'}
                autoComplete="off"
                placeholder={prompts[t.mode]}
                value={e.when}
                aria-invalid={invalid}
                onChange={(ev) => update({ when: ev.target.value }, 'when')}
              />
            </label>
            {t.mode !== 'project' && (
              <small className={invalid ? 'warning' : ''}>
                {invalid ? 'Use ' : ''}
                {prompts[t.mode]}
              </small>
            )}
            <label>
              Details
              <textarea
                rows={2}
                placeholder="What happened?"
                value={e.detail}
                onChange={(ev) => update({ detail: ev.target.value }, 'detail')}
              />
            </label>
            <div className="tlColors">
              {colors.map((a) => (
                <button
                  key={a}
                  title={'Event colour ' + a}
                  aria-label={'Event colour ' + a}
                  style={{ background: a }}
                  onClick={() => update({ color: a })}
                >
                  {e.color === a && <Check size={14} />}
                </button>
              ))}
              <input
                type="color"
                title="Custom colour"
                aria-label="Custom event colour"
                value={e.color}
                onChange={(ev) => update({ color: ev.target.value }, 'color')}
              />
            </div>
            <label>
              Source link
              <div className="inline">
                <input
                  type="url"
                  placeholder="https://"
                  value={e.url}
                  onChange={(ev) => update({ url: ev.target.value }, 'url')}
                />
                {web(e.url) && (
                  <a title="Open source" target="_blank" rel="noreferrer" href={web(e.url)}>
                    <ExternalLink size={16} />
                  </a>
                )}
              </div>
            </label>
            <label>
              Linked cards and media
              {candidates.length > 10 && (
                <input
                  type="search"
                  value={query}
                  placeholder="Search this board"
                  onChange={(ev) => search(ev.target.value)}
                />
              )}
              <select
                value=""
                disabled={!matches.length}
                onChange={(ev) => {
                  if (ev.target.value) update({ cardIds: [...e.cardIds, ev.target.value] })
                  search('')
                }}
              >
                <option value="">
                  {matches.length ? 'Choose a card…' : query ? 'No matches' : 'No more cards to link'}
                </option>
                {matches.map((a) => (
                  <option key={a.id} value={a.id}>
                    {titleOf(a)} · {a.mediaType || a.kind}
                  </option>
                ))}
              </select>
            </label>
            {e.cardIds.map((id) => {
              const n = b.cards.find((a) => a.id === id)
              return (
                <div key={id} className="tlLinked">
                  <button title="Reveal on board" disabled={!n} onClick={() => action('Reveal', id)}>
                    <Link2 size={15} />
                    <span>{n ? titleOf(n) : 'Missing card'}</span>
                  </button>
                  {n && t.mode === 'media' && sourceTimecode(n, t.fps) && (
                    <button
                      title="Use source start time"
                      aria-label="Use source start time"
                      onClick={() => update({ when: sourceTimecode(n, t.fps) })}
                    >
                      <MapPin size={15} />
                    </button>
                  )}
                  {n?.mediaType && (
                    <button
                      title="Open linked media"
                      aria-label="Open linked media"
                      onClick={() => action('Play', id)}
                    >
                      <Maximize2 size={14} />
                    </button>
                  )}
                  {n && (
                    <button title="Edit card" onClick={() => action('Edit', id)}>
                      <Pencil size={14} />
                    </button>
                  )}
                  <button
                    title="Unlink"
                    aria-label="Unlink card"
                    onClick={() => update({ cardIds: e.cardIds.filter((v) => v !== id) })}
                  >
                    <X size={15} />
                  </button>
                </div>
              )
            })}
            <div className="tlActions">
              {!t.proportional && (
                <>
                  <button disabled={!current} onClick={() => move(-1)} aria-label="Move event earlier">
                    <ArrowUp size={15} />
                    Earlier
                  </button>
                  <button
                    disabled={current >= list.length - 1}
                    onClick={() => move(1)}
                    aria-label="Move event later"
                  >
                    <ArrowDown size={15} />
                    Later
                  </button>
                </>
              )}
              <button
                className="dangerText"
                onClick={() => {
                  const events = t.events.filter((a) => a.id !== e.id)
                  select(c.id, (list[current + 1] || list[current - 1])?.id || '')
                  save({ ...t, events })
                }}
              >
                <Trash2 size={14} />
                Remove
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
