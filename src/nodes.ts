import { type Board, type Card, titleOf, web } from './model'

// Read only known scalar fields. Imported project metadata can include large cue arrays.
export function text(c: Card, key: string) {
  const v = c.meta?.[key]
  return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
}
export function positive(c: Card, key: string) {
  const value = c.meta?.[key]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}
export function withMeta(c: Card, patch: Record<string, unknown>): Partial<Card> {
  return { meta: { ...c.meta, ...patch } }
}

export type Task = { text: string; done: boolean }
const marker = /^\[[ xX]\]/
export function taskRows(c: Card): Task[] {
  const lines = c.body.split(/\r?\n/).filter((line) => line.trim())
  if (!lines.some((line) => marker.test(line))) return [{ text: c.body, done: !!c.done }]
  return lines.map((line) => ({ text: line.replace(/^\[[ xX]\][ \t]?/, ''), done: /^\[x\]/i.test(line) }))
}
export function taskPatch(c: Card, rows: Task[]): Partial<Card> {
  const done = rows.length > 0 && rows.every((row) => row.done)
  // Keep a legacy plain checklist item plain, including its original line breaks.
  if (rows.length === 1 && !/^\[[ xX]\]/m.test(c.body) && !/^\[[ xX]\]/m.test(rows[0].text)) {
    return { body: rows[0].text, done }
  }
  const body = rows
    .flatMap((row) => row.text.split(/\r?\n/).map((line) => (row.done ? '[x] ' : '[ ] ') + line))
    .join('\n')
  return { body, done }
}
export function progress(c: Card) {
  const rows = taskRows(c)
  const total = rows.length
  const complete = rows.filter((r) => r.done).length
  return { complete, total, percent: Math.round((100 * complete) / total) }
}

export function seconds(value: string): number | undefined {
  const parts = value.trim().replace(',', '.').split(':')
  if (
    parts.length > 3 ||
    !/^\d+(?:\.\d{1,3})?$/.test(parts.at(-1)!) ||
    parts.slice(0, -1).some((n) => !/^\d+$/.test(n)) ||
    parts.slice(1).some((n) => Number(n) >= 60)
  )
    return
  const total = parts.reduce((sum, n) => sum * 60 + Number(n), 0)
  if (Number.isSafeInteger(Math.round(total * 1000))) return Math.round(total * 1000) / 1000
}
export function clock(value?: number) {
  if (value == null || value < 0 || !Number.isFinite(value)) return ''
  const ms = Math.round(value * 1000)
  const pad = (v: number) => String(v).padStart(2, '0')
  const hours = Math.floor(ms / 3600000)
  return (
    (hours ? pad(hours) + ':' : '') +
    pad(Math.floor(ms / 60000) % 60) +
    ':' +
    pad(Math.floor(ms / 1000) % 60) +
    (ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0') : '')
  )
}
export function readRange(first: string, last: string, duration?: number): Partial<Card> | string {
  if (!first.trim() && !last.trim()) return { start: undefined, end: undefined }
  const start = seconds(first),
    end = seconds(last)
  if (start == null || end == null) return 'Enter both points in seconds or HH:MM:SS.mmm.'
  if (end <= start) return 'Out must come after In.'
  if (duration && end > duration + 0.0005)
    return 'Out exceeds the source duration of ' + clock(duration) + '.'
  return { start, end }
}
export function readingTime(script: string) {
  const han = script.match(/\p{Script=Han}/gu)?.length || 0
  const words =
    script.replace(/\p{Script=Han}/gu, ' ').match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length || 0
  return { han, words, seconds: Math.ceil(han / 4 + words / 2.5) }
}
export function citation(c: Card) {
  const url = c.url && web(c.url)
  const page = text(c, 'page')
  return [
    text(c, 'creator'),
    c.title.trim() ? '“' + c.title.trim() + '”' : '',
    text(c, 'publication'),
    text(c, 'publishedOn'),
    page && 'p. ' + page,
    url,
    text(c, 'accessedOn') && 'accessed ' + text(c, 'accessedOn'),
  ]
    .filter(Boolean)
    .join(', ')
}

export function evidenceFor(board: Board, claimId: string) {
  const byId = new Map(board.cards.map((c) => [c.id, c]))
  return board.edges.flatMap((edge) => {
    const other = edge.to === claimId ? edge.from : edge.from === claimId ? edge.to : ''
    const card = byId.get(other)
    if (!card || card.id === claimId) return []
    const relation = edge.label?.trim().toLowerCase()
    if (relation !== 'supports' && relation !== 'contradicts') return []
    return [{ id: edge.id, card, supports: relation === 'supports' }]
  })
}

export function scenePlan(board: Board, scene: Card) {
  const shots = board.cards.filter((c) => c.kind === 'shot' && c.parentId === scene.id)
  // First Cut defaults to 5 seconds on export when a shot has no saved duration.
  const fallback = shots.filter((s) => !positive(s, 'duration')).length
  const total = shots.reduce((t, s) => t + (positive(s, 'duration') || 5), 0)
  return { shots, total, fallback }
}
export function cameraDetails(c: Card) {
  return ['shotSize', 'cameraAngle', 'cameraMove', 'lens']
    .map((key) => text(c, key).trim())
    .filter(Boolean)
    .join(', ')
}
export function shotPrompt(c: Card) {
  const details = cameraDetails(c)
  if (!details) return c.body
  const line = 'Camera — ' + details
  if (c.body.split(/\r?\n/).includes(line)) return c.body
  const original = c.body || c.title
  return original + (original && !original.endsWith('\n') ? '\n' : '') + line
}
export function dimensions(c: Card) {
  const w = positive(c, 'width'),
    h = positive(c, 'height')
  return w && h ? w + ' × ' + h : ''
}
export function durationLabel(duration?: number) {
  return duration ? Number(duration.toFixed(3)) + ' s' : ''
}

export function nodeSummary(c: Card): string {
  const m = (key: string) => text(c, key).trim()
  const join = (...items: (string | undefined)[]) => items.filter(Boolean).join(' · ')
  const span =
    c.start != null && c.end != null && c.end > c.start ? clock(c.start) + '–' + clock(c.end) : ''
  const length = durationLabel(positive(c, 'duration'))
  switch (c.kind) {
    case 'task': {
      const { complete, total } = progress(c)
      return join(
        complete + '/' + total + ' done',
        m('priority'),
        m('assignee'),
        m('dueDate') && 'Due ' + m('dueDate'),
      )
    }
    case 'question':
      return join(m('questionStatus') || 'Open', m('answer'), m('assignee'))
    case 'claim':
      return join(m('verification') || 'Unchecked', m('checkedBy'), m('checkedOn'), m('verificationNotes'))
    case 'quote':
    case 'clip':
      return join(c.speaker, span, m('assetName'), m('attribution'), m('notes'))
    case 'reference':
    case 'source':
      return join(
        m('creator'),
        m('publication'),
        m('publishedOn'),
        m('accessedOn'),
        m('page') && 'p. ' + m('page'),
        m('attribution'),
        m('notes'),
      )
    case 'scene':
      return join(length, m('location'), m('timeOfDay'), m('sceneStatus'))
    case 'shot':
      return join(cameraDetails(c), length, dimensions(c), m('productionStatus'))
    case 'story':
      return join(
        c.body.trim() ? '≈ ' + clock(readingTime(c.body).seconds) + ' read' : '',
        c.speaker,
        span,
        m('storyRole'),
        m('notes'),
      )
    case 'image':
    case 'video':
    case 'audio':
      return join(
        length,
        span,
        dimensions(c),
        m('credit'),
        m('rights'),
        m('altText'),
        m('recordedOn'),
        m('frameRate') && m('frameRate') + ' fps',
        c.speaker,
        m('sampleRate') && m('sampleRate') + ' Hz',
        m('licence'),
        m('location'),
      )
    case 'pdf':
      return join(
        m('page') && 'p. ' + m('page'),
        m('creator'),
        m('publication'),
        m('publishedOn'),
        m('accessedOn'),
        m('attribution'),
        m('notes'),
      )
    default:
      return ''
  }
}
export function evidenceOptions(cards: Card[], exclude: Set<string>, search: string) {
  const q = search.toLowerCase().trim()
  return cards
    .filter(
      (c) =>
        !exclude.has(c.id) &&
        (!q ||
          [titleOf(c), c.body, c.url, c.speaker, c.translation].some((s) => s?.toLowerCase().includes(q))),
    )
    .slice(0, 60)
}
