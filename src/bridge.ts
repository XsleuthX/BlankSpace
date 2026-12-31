import { readBatch, type StoryRequest, type Batch, type Receipt } from './assembly'
import { bounds, card, grid, uid, type Board, type Card } from './model'
import { groupLocks, isLocked } from './groups'
import { colors } from './timeline'

const version = 'bs-reader/1'
export type Track = { project: string; asset: string; track: 'A' | 'B' }
export type Line = { id: string; text: string; start: number; end: number; speaker: string }
export type Snapshot = Track & { title: string; label: string; revision: number; lines: Line[] }
export type Request =
  { mode: 'read' } | (Track & ({ mode: 'refresh'; ids: string[] } | { mode: 'jump'; cue: string }))
const id = (x: unknown): x is string => typeof x === 'string' && /^[\w.:-]{1,160}$/.test(x)
const validTrack = (x: any): x is Track => id(x?.project) && id(x.asset) && ['A', 'B'].includes(x.track)
const equal = (a: Track, b: Track) =>
  a.project === b.project && a.asset === b.asset && a.track === b.track
const name = (s: unknown, max = 180) => typeof s === 'string' && s.length <= max
export function decode(s: any, q: Request): Snapshot {
  const bad = () => {
    throw Error('Invalid Transcriber selection. Please reconnect.')
  }
  if (!validTrack(s) || (q.mode !== 'read' && !equal(s, q)) || q.mode === 'jump') bad()
  if (
    !name(s.title) ||
    !name(s.label) ||
    !Number.isSafeInteger(s.revision) ||
    s.revision < 0 ||
    !Array.isArray(s.lines) ||
    s.lines.length > 100 ||
    (q.mode === 'read' && !s.lines.length)
  )
    bad()
  const seen = new Set<string>()
  let size = 0
  const lines = s.lines.map(({ id: key, text, speaker, start, end }: Line) => {
    if (
      !id(key) ||
      seen.has(key) ||
      !name(text, 8000) ||
      !text.trim() ||
      !name(speaker, 120) ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > 1e8 ||
      (q.mode === 'refresh' && !q.ids.includes(key))
    )
      bad()
    size += text.length
    seen.add(key)
    return { id: key, text, speaker, start, end }
  })
  if (size > 100000) bad()
  const { title, project, asset, label, track, revision } = s
  return { title, project, asset, label, track, revision, lines }
}
export function linked(c: Card) {
  const r = c.meta?.transcriber as any
  if (c.kind !== 'quote' || !validTrack(r) || !id((r as any).cue)) return
  return { project: r.project, asset: r.asset, track: r.track, cue: (r as any).cue as string }
}
export function requestFor(b: Board, c: Card, mode: 'jump' | 'refresh'): Request {
  const ref = linked(c)
  if (!ref) throw Error('This quote has no source connection.')
  const { project, asset, track, cue } = ref
  if (mode === 'jump') return { project, asset, track, cue, mode }
  const ids = new Set([cue])
  for (const item of b.cards) {
    const key = linked(item)
    if (key && equal(key, ref) && ids.size < 100) ids.add(key.cue)
  }
  return { mode, project, asset, track, ids: [...ids] }
}
export function matches(event: MessageEvent, origin: string, popup: Window, nonce: string) {
  return (
    event.source === popup &&
    event.origin === origin &&
    event.data?.nonce === nonce &&
    event.data?.version === version &&
    event.data?.action === 'ready'
  )
}
export function connect(request: Request, receive: (s?: Snapshot, error?: string) => void) {
  return exchange(request, receive)
}
export function connectStory(
  request: StoryRequest,
  receive: (s?: Batch | Receipt, error?: string) => void,
) {
  return exchange(request, receive)
}
function exchange(request: Request | StoryRequest, receive: (s?: any, error?: string) => void) {
  const local = location.origin === 'http://127.0.0.1:3410'
  if (!local && location.origin !== 'https://blankspace-studio.onrender.com')
    throw Error('Use the Render version of BlankSpace to connect to Transcriber.')
  const origin = local ? 'http://127.0.0.1:3411' : 'https://transcriberv2.onrender.com'
  const nonce = crypto.randomUUID()
  const popup = window.open(origin + '/#blankspace=' + nonce, '_blank', 'popup,width=650,height=820')
  if (!popup) throw Error('Allow pop-ups for BlankSpace, then try again.')
  const { port1, port2 } = new MessageChannel()
  let stopped = false
  function stop(action = 'cancel') {
    if (stopped) return
    stopped = true
    window.removeEventListener('message', hello)
    window.removeEventListener('pagehide', leave)
    clearInterval(watch)
    clearTimeout(expiry)
    port1.postMessage({ action })
    port1.close()
    port2.close()
  }
  function leave() {
    stop()
  }
  function fail(error: string) {
    if (!stopped) {
      stop()
      receive(undefined, error)
    }
  }
  function hello(e: MessageEvent) {
    if (!popup || !matches(e, origin, popup, nonce)) return
    window.removeEventListener('message', hello)
    popup.postMessage({ version, nonce, action: 'connect', request }, origin, [port2])
  }
  port1.onmessage = ({ data }) => {
    if (stopped || data?.version !== version || data.nonce !== nonce) return
    try {
      if (request.mode === 'interviews') {
        if (data.action !== 'interviews') return
        const batch = readBatch(data.batch)
        if (!!batch.existing !== !!request.revise) throw Error('Wrong operation')
        stop('received')
        receive(batch)
        return
      }
      if (request.mode === 'proposal') {
        if (
          data.action !== 'created' ||
          data.count !== request.picks.length ||
          typeof data.shared !== 'boolean'
        )
          return
        stop('received')
        receive({ count: data.count, shared: data.shared })
        return
      }
      if (request.mode === 'jump' ? data.action !== 'jumped' : data.action !== 'quotes') return
      const result = request.mode === 'jump' ? undefined : decode(data.snapshot, request)
      stop('received')
      receive(result)
    } catch {
      fail('Invalid selection from Transcriber. Try fewer or shorter excerpts.')
    }
  }
  window.addEventListener('message', hello)
  window.addEventListener('pagehide', leave)
  const watch = setInterval(() => {
    if (popup.closed)
      fail(
        request.mode === 'proposal'
          ? 'Window closed. If you approved, check Story before retrying.'
          : 'Connection closed. No cards changed.',
      )
  }, 750)
  const expiry = setTimeout(() => fail('Selection expired. Reconnect to Transcriber.'), 15 * 60 * 1000)
  return leave
}

function fields(s: Snapshot, l: Line, c?: Card) {
  const { project, asset, track, revision } = s
  const meta = {
    ...c?.meta,
    app: 'Transcriber',
    sourceId: JSON.stringify([project, asset]),
    assetKey: asset,
    assetName: s.label,
    track,
    transcriber: { project, asset, track, cue: l.id, revision, title: s.title },
    cues: track === 'A' ? [l] : [],
    cuesB: track === 'B' ? [l] : [],
    cueRefs: track === 'A' ? [l.id] : [],
    cueRefsB: track === 'B' ? [l.id] : [],
  }
  return { body: l.text, speaker: l.speaker, start: l.start, end: l.end, meta }
}
const same = (c: Card, l: Line) =>
  c.body === l.text && c.start === l.start && c.end === l.end && (c.speaker || '') === l.speaker
export function review(b: Board, s: Snapshot, q: Request) {
  const ownership = groupLocks(b.cards)
  const existing = new Map<string, Card[]>()
  for (const c of b.cards) {
    const r = linked(c)
    if (r && equal(r, s)) existing.set(r.cue, [...(existing.get(r.cue) || []), c])
  }
  const keys = q.mode === 'refresh' ? q.ids : s.lines.map((l) => l.id)
  return keys.map((key) => {
    const line = s.lines.find((l) => l.id === key)
    const found = existing.get(key) || []
    const c = found[0]
    const prior = ((s.track === 'A' ? c?.meta?.cues : c?.meta?.cuesB) as Line[])?.[0]
    const savedRevision = (c?.meta?.transcriber as any)?.revision
    const state =
      s.revision > 0 && savedRevision > s.revision
        ? 'Older revision'
        : !line
          ? 'Missing in source'
          : !c
            ? q.mode === 'refresh'
              ? 'Removed on board'
              : 'New'
            : found.length > 1
              ? 'Duplicate on board'
              : same(c, line)
                ? 'Linked'
                : isLocked(c, ownership)
                  ? 'Locked'
                  : !prior || prior.id !== key || !same(c, prior)
                    ? 'Edited on board'
                    : 'Source changed'
    return { key, c, state, line }
  })
}
export function applySelection(b: Board, s: Snapshot, q: Request, include: string[], timeline: boolean) {
  const items = review(b, s, q).filter(
    (i) => include.includes(i.key) && i.line && ['New', 'Linked', 'Source changed'].includes(i.state),
  )
  if (!items.length) throw Error('No applicable quotes. Review the selection again.')
  const created: Card[] = [],
    updated = new Map<string, Card>()
  const result = items.map(({ line, c, state }) => {
    if (c) {
      if (state === 'Source changed') updated.set(c.id, { ...c, ...fields(s, line!, c) })
      return updated.get(c.id) || c
    }
    const quote = card({
      kind: 'quote',
      w: 300,
      h: 205,
      title: line!.speaker || s.label,
      ...fields(s, line!),
    })
    created.push(quote)
    return quote
  })
  const rect = bounds(b.cards),
    x = b.cards.length ? rect.x + rect.w + 96 : 0,
    y = rect.y
  const extra: Card[] = []
  if (timeline) {
    extra.push(
      card({
        kind: 'timeline',
        title: s.label + ' · ' + s.track,
        x,
        y,
        w: 960,
        h: 300,
        meta: {
          linkedExcerpts: true,
          timelineMode: 'media',
          spacing: 'proportional',
          events: result.map((c, i) => ({
            id: uid(),
            title: c.title,
            when: c.start!.toFixed(3),
            cardIds: [c.id],
            detail: c.body,
            color: colors[i % colors.length],
            url: '',
          })),
        },
      }),
    )
  }
  extra.push(...grid(created, 3).map((c) => ({ ...c, x: x + c.x, y: y + c.y + (timeline ? 336 : 0) })))
  // Mirror only untouched marker fields. Preserve user timing, writing and layout.
  if (updated.size) {
    const before = new Map(b.cards.map((c) => [c.id, c]))
    const locks = groupLocks(b.cards)
    for (const c of b.cards) {
      if (
        c.kind !== 'timeline' ||
        !c.meta?.linkedExcerpts ||
        c.meta.timelineMode !== 'media' ||
        isLocked(c, locks) ||
        !Array.isArray(c.meta.events)
      )
        continue
      let touched = false
      const events = c.meta.events.map((e) => {
        if (!Array.isArray(e?.cardIds) || e.cardIds.length !== 1) return e
        const prev = before.get(e.cardIds[0]),
          now = updated.get(e.cardIds[0])
        if (!prev || !now || prev.start == null || now.start == null) return e
        touched = true
        return {
          ...e,
          detail: e.detail === prev.body ? now.body : e.detail,
          when: e.when === prev.start.toFixed(3) ? now.start.toFixed(3) : e.when,
        }
      })
      if (touched) before.set(c.id, { ...c, meta: { ...c.meta, events } })
    }
    b = { ...b, cards: [...before.values()] }
  }
  const cards = [...b.cards.map((c) => updated.get(c.id) || c), ...extra]
  const saved = new Map(cards.map((c) => [c.id, c]))
  return {
    next: { ...b, cards },
    quotes: result.map((c) => saved.get(c.id)!),
    extra,
    updated: updated.size,
    added: created.length,
  }
}
