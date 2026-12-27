import { clip, uid, type Card } from './model'

export type Mode = 'history' | 'media' | 'project'
export type Milestone = {
  id: string
  title: string
  detail: string
  when: string
  cardIds: string[]
  color: string
  url: string
  starterDate?: string
  // A switch from dates to media and back must never erase a producer's work.
  previous?: Partial<Record<Mode, string>>
}
export type Timeline = {
  mode: Mode
  proportional: boolean
  fps: number
  events: Milestone[]
}
export const colors = ['#7550e8', '#0b9488', '#d07921', '#d34966', '#397ace', '#596172']
export const modes = { history: 'History', media: 'Media', project: 'Project' }
export const rates = [24, 25, 30, 50, 60]
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const color = (value: unknown, i: number) =>
  /^#[0-9a-f]{6}$/i.test(text(value)) ? text(value) : colors[i % colors.length]
const pad = (n: number, count = 2) => String(n).padStart(count, '0')
const day = 86_400_000

/** Interpret source offsets in seconds, calendar entries in whole UTC days.
 * Using setUTCFullYear avoids Date.UTC's 1900 offset for years 1 through 99.
 * Astronomical year zero represents 1 BCE internally, never in the editor. */
export function position(label: string, mode: Mode, fps = 25): number | null {
  const value = label.trim()
  if (!value) return null
  if (mode === 'media') {
    if (/^\d{1,9}(?:\.\d{1,3})?$/.test(value)) return Number(value)
    const frames = /^(\d{1,6}):(\d\d):(\d\d):(\d\d)$/.exec(value)
    if (frames) {
      const [, h, m, s, f] = frames.map(Number)
      return m < 60 && s < 60 && f < fps ? h * 3600 + m * 60 + s + f / fps : null
    }
    const clock = /^(?:(\d{1,6}):)?(\d{1,6}):(\d{2}(?:\.\d{1,3})?)$/.exec(value)
    if (!clock || +clock[3] >= 60 || (clock[1] && +clock[2] >= 60)) return null
    return +(clock[1] || 0) * 3600 + +clock[2] * 60 + +clock[3]
  }
  const parts = /^(-?)(\d{1,4})(?:-(\d\d)(?:-(\d\d))?)?\s*(BCE?|CE|AD)?$/i.exec(value)
  if (!parts || !+parts[2] || (parts[1] && parts[5])) return null
  if (mode === 'project' && !/^\d{4}-\d\d-\d\d$/.test(value)) return null
  const year = parts[1] || /^BC/i.test(parts[5] || '') ? 1 - Number(parts[2]) : +parts[2]
  const month = +(parts[3] || 1) - 1,
    date = +(parts[4] || 1)
  const d = new Date(0)
  d.setUTCFullYear(year, month, date)
  return d.getUTCFullYear() === year && d.getUTCMonth() === month && d.getUTCDate() === date
    ? d.getTime() / day
    : null
}

export function displayAt(value: number, mode: Mode, fps = 25, example = '') {
  if (mode === 'media') {
    const frames = Math.round(clip(value, 0, 3_599_999_999) * fps)
    const sec = Math.floor(frames / fps)
    return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60, frames % fps]
      .map((n) => pad(n))
      .join(':')
  }
  const d = new Date(Math.round(value) * day)
  const year = d.getUTCFullYear()
  if (year > 9999) return mode === 'history' ? '9999' : '9999-12-31'
  if (year < (mode === 'history' ? -9998 : 1)) return mode === 'history' ? '9999 BCE' : '0001-01-01'
  if (mode === 'history' && /^-?\d{1,4}\s*(BCE?|CE|AD)?$/i.test(example))
    return year <= 0 ? 1 - year + ' BCE' : String(year)
  const ym = pad(year <= 0 ? 1 - year : year, 4) + '-' + pad(d.getUTCMonth() + 1)
  const monthOnly = mode === 'history' && /^-?\d{1,4}-\d\d\s*(BCE?|CE|AD)?$/i.test(example)
  return ym + (monthOnly ? '' : '-' + pad(d.getUTCDate())) + (year <= 0 ? ' BCE' : '')
}

function today() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / day
}

function mark(i: number, title: string, when: string): Milestone {
  return { id: uid(), title, when, detail: '', cardIds: [], color: colors[i % colors.length], url: '' }
}
const starterTitles = ['Research', 'Production', 'Review']
export function timelineDefaults(): Partial<Card> {
  const start = today()
  return {
    kind: 'timeline',
    title: 'Timeline',
    w: 650,
    h: 268,
    meta: {
      timelineMode: 'project',
      events: starterTitles.map((name, i) => {
        const starterDate = displayAt(start + i * 7, 'project')
        return { ...mark(i, name, starterDate), starterDate }
      }),
    },
  }
}

export function timelineOf(c: Card, cards: Card[] = []): Timeline {
  const meta = c.meta || {}
  const mode =
    meta.timelineMode === 'media' || meta.timelineMode === 'project' ? meta.timelineMode : 'history'
  const legacy = !Array.isArray(meta.events) && Array.isArray(meta.timestamps)
  const items = legacy ? [...(meta.timestamps as any[])] : Array.isArray(meta.events) ? meta.events : []
  if (legacy) {
    const axis = meta.direction === 'v' ? 'y' : 'x'
    items.sort((a, b) => Number(a?.[axis] || 0) - Number(b?.[axis] || 0))
  }
  const seen = new Set<string>()
  const events = items.map((e, i): Milestone => {
    let id = text(e?.id) || 'evt-' + i
    while (seen.has(id)) id += '-copy'
    seen.add(id)
    const linked = legacy ? [e?.linkedGroupId] : Array.isArray(e?.cardIds) ? e.cardIds : []
    const cardIds = [...new Set<string>(linked.filter((v: unknown) => text(v) && v !== c.id))]
    const title =
      text(e?.title) || (legacy ? cards.find((n) => n.id === cardIds[0])?.title || 'Marker ' + (i + 1) : '')
    const previous: Milestone['previous'] = {}
    for (const k of ['history', 'media', 'project'] as const)
      if (typeof e?.previous?.[k] === 'string') previous[k] = e.previous[k]
    return {
      id,
      title,
      when: text(e?.when),
      detail: text(e?.detail),
      url: text(e?.url),
      cardIds,
      color: color(e?.color || (legacy ? c.color : ''), i),
      starterDate: text(e?.starterDate) || undefined,
      previous,
    }
  })
  return {
    mode,
    events,
    fps: rates.includes(Number(meta.fps)) ? Number(meta.fps) : 25,
    proportional: meta.spacing === 'proportional',
  }
}
export function timelinePatch(c: Card, t: Timeline): Partial<Card> {
  const { direction, ...meta } = c.meta || {}
  return {
    meta: {
      ...meta,
      timelineMode: t.mode,
      events: t.events,
      fps: t.fps,
      spacing: t.proportional ? 'proportional' : 'equal',
    },
    ...(direction
      ? { w: Math.max(600, Math.min(1000, direction === 'v' ? c.h : c.w)), h: 268, color: undefined }
      : {}),
  }
}
export function switchMode(t: Timeline, mode: Mode): Timeline {
  if (mode === t.mode) return t
  const events = t.events.map((e) => {
    const previous = { ...e.previous, [t.mode]: e.when }
    // Calendar dates shared by History and Project need no conversion.
    const common = t.mode !== 'media' && mode !== 'media' && position(e.when, mode) != null
    return { ...e, previous, when: common ? e.when : (previous[mode] ?? '') }
  })
  return { ...t, mode, events }
}

// Never infer that an editorial event is a disposable example from its title alone.
function untouchedStarters(t: Timeline) {
  return (
    t.events.length === starterTitles.length &&
    t.events.every((e, i) => {
      const times = { ...e.previous, [t.mode]: e.when }
      return (
        !!e.starterDate &&
        times.project === e.starterDate &&
        !times.media &&
        (!times.history || times.history === e.starterDate) &&
        e.title === starterTitles[i] &&
        e.color === colors[i] &&
        !e.detail &&
        !e.url &&
        !e.cardIds.length
      )
    })
  )
}

export const timedBatchSize = 24
function hasSourceStart(c: Card): c is Card & { start: number } {
  return c.start != null && Number.isFinite(c.start) && c.start >= 0 && c.start <= 3_599_999_999
}
export function sourceTimecode(c: Card, fps: number) {
  return hasSourceStart(c) ? displayAt(c.start, 'media', fps) : ''
}

/** Ignore already linked IDs, including links added by hand. Two recordings may
 * start at the same time and should still have independently editable markers. */
export function timedSelection(t: Timeline, cards: Card[]) {
  const linked = new Set(t.events.flatMap((e) => e.cardIds))
  const all = cards.filter((c) => (c.kind === 'clip' || c.kind === 'quote') && hasSourceStart(c))
  const available = all
    .filter((c) => {
      if (linked.has(c.id)) return false
      linked.add(c.id)
      return true
    })
    .sort((a, b) => a.start! - b.start!)
  return {
    total: all.length,
    available: available.length,
    batch: available.slice(0, timedBatchSize),
    replace: available.length > 0 && untouchedStarters(t),
  }
}

export function addTimedCards(t: Timeline, cards: Card[]) {
  const { batch, replace } = timedSelection(t, cards)
  if (!batch.length) return { timeline: t, added: [] as Milestone[] }
  const base = switchMode(t, 'media')
  const kept = replace ? [] : base.events
  const added = batch.map((source, i) => {
    const label =
      source.title.trim() ||
      source.speaker?.trim() ||
      source.body.split('\n')[0].trim().slice(0, 70) ||
      (source.kind === 'quote' ? 'Quote' : 'Clip')
    const context = [text(source.meta?.assetName), source.speaker !== label ? source.speaker : '']
      .filter(Boolean)
      .join(' · ')
    const detail = [context, source.body, source.translation].filter(Boolean).join('\n')
    return { ...mark(kept.length + i, label, sourceTimecode(source, t.fps)), cardIds: [source.id], detail }
  })
  return { timeline: { ...base, events: kept.concat(added) }, added }
}
export function chronological(t: Timeline) {
  return t.events
    .map((event) => ({ event, at: position(event.when, t.mode, t.fps) }))
    .sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity))
    .map((x) => x.event)
}
export function timelineScale(t: Timeline) {
  const events = t.proportional ? chronological(t) : t.events
  const values = events.map((e) => position(e.when, t.mode, t.fps))
  const known = values.filter((n): n is number => n != null).sort((a, b) => a - b)
  const step = t.mode === 'media' ? 10 : t.mode === 'history' ? 365 : 7
  const first = known[0] ?? (t.mode === 'media' ? 0 : today()),
    last = known.at(-1) ?? first
  const span = Math.max(t.mode === 'media' ? 1 / t.fps : 1, last - first)
  const margin = first === last ? step : span * 0.08
  const start = Math.max(t.mode === 'media' ? 0 : -Infinity, first - margin),
    end = last + margin
  // Undated events occupy a separate tail, never a fictitious date on the scale.
  const split = known.length && known.length < events.length ? known.length / events.length : 1
  const points = events.map((event, i) => ({
    event,
    fraction:
      !t.proportional || values[i] == null
        ? (i + 0.5) / events.length
        : ((values[i]! - start) / (end - start)) * split,
  }))
  return { points, start, end, split }
}
export function atFraction(t: Timeline, ratio: number, example = '') {
  const { start, end, split } = timelineScale(t)
  return displayAt(start + clip(ratio / split, 0, 1) * (end - start), t.mode, t.fps, example)
}
export function moveEvent(t: Timeline, id: string, ratio: number): Timeline {
  const old = t.events.find((e) => e.id === id)
  if (!old) return t
  if (t.proportional) {
    const when = atFraction(t, ratio, old.when)
    return { ...t, events: t.events.map((e) => (e.id === id ? { ...e, when } : e)) }
  }
  const events = t.events.filter((e) => e.id !== id)
  events.splice(clip(Math.floor(ratio * t.events.length), 0, events.length), 0, old)
  return { ...t, events }
}
export function addEvent(t: Timeline, ratio?: number) {
  const events = t.events.slice()
  const end = chronological(t)
    .filter((e) => position(e.when, t.mode, t.fps) != null)
    .at(-1)
  const last = end ? position(end.when, t.mode, t.fps) : null
  const next =
    last == null
      ? t.mode === 'media'
        ? 0
        : today()
      : last + (t.mode === 'media' ? 10 : t.mode === 'history' ? 366 : 1)
  const when =
    ratio != null && t.proportional
      ? atFraction(t, ratio, end?.when)
      : ratio != null && t.events.length
        ? ''
        : displayAt(next, t.mode, t.fps, t.mode === 'history' ? '2000' : '')
  const event = mark(events.length, '', when)
  events.splice(
    ratio == null || t.proportional
      ? events.length
      : clip(Math.round(events.length * ratio), 0, events.length),
    0,
    event,
  )
  return { timeline: { ...t, events }, event }
}
export function timelineSummary(c: Card): string {
  if (c.kind !== 'timeline') return ''
  const t = timelineOf(c)
  return (t.proportional ? chronological(t) : t.events)
    .map((e) => [e.when, e.title, e.detail].filter(Boolean).join(' · '))
    .filter(Boolean)
    .join('\n')
}

// Frame-labelled offsets are relative to the current timebase. Preserve real
// time to the nearest target frame. Second-based entries keep their precision.
export function changeRate(t: Timeline, fps: number): Timeline {
  if (t.mode !== 'media' || fps === t.fps || !rates.includes(fps)) return t
  const events = t.events.map((e) => {
    if (e.when.split(':').length !== 4) return e
    const sec = position(e.when, 'media', t.fps)
    return sec === null ? e : { ...e, when: displayAt(sec, 'media', fps) }
  })
  return { ...t, fps, events }
}
