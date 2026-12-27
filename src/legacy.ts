import { Parser } from 'htmlparser2'
import { web as safeURL, type Card, type Edge, type ImportResult, type Point } from './model'

type Row = Record<string, any>
const record = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const key = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : str(v).trim())
const flag = (v: unknown) => v === true || v === 'true' || v === 1 || v === '1'
const lists = ['groups', 'nodes', 'textboxes', 'checklists', 'timelines'] as const

// A downloaded board is the payload itself. The localStorage saved-board list wraps it in data.
function payload(raw: any): Row | undefined {
  if (!record(raw) || raw.cards) return
  const d = record(raw.data) && !raw.nodes ? raw.data : raw
  if (d.cards || !lists.some((k) => Array.isArray(d[k]))) return
  if (d.version != null) return /^4(?:\.\d+)*$/.test(key(d.version)) ? d : undefined
  if (
    Array.isArray(d.textboxes) ||
    Array.isArray(d.checklists) ||
    (Array.isArray(d.nodes) &&
      (Array.isArray(d.wires) || d.nodes.some((n: any) => record(n) && 'assetUrl' in n)))
  )
    return d
}

export function isLegacy(raw: any): boolean {
  return !!payload(raw)
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(str(value).trim().replace(/px$/i, '') || NaN)
  return Number.isFinite(n) ? n : fallback
}
function positive(value: unknown, fallback: number): number {
  const n = num(value)
  return n > 0 ? n : fallback
}
function point(p: any): Point | undefined {
  const x = num(p?.x, NaN),
    y = num(p?.y, NaN)
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y }
}
function web(v: unknown): string | undefined {
  const value = str(v).trim()
  if (/^https?:\/\//i.test(value) && safeURL(value)) return value
}

// Convert the browser's computed rgb/rgba strings to the studio's solid tint plus opacity.
function color(value: unknown) {
  const s = str(value).trim().toLowerCase()
  if (s === 'transparent') return { hex: '#ffffff', alpha: 0 }
  if (s === 'white' || s === 'black') return { hex: s === 'black' ? '#000000' : '#ffffff', alpha: 1 }
  if (/^#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/.test(s)) {
    const full =
      s.length < 6
        ? s
            .slice(1)
            .split('')
            .map((c) => c + c)
            .join('')
        : s.slice(1)
    return { hex: '#' + full.slice(0, 6), alpha: parseInt(full.slice(6) || 'ff', 16) / 255 }
  }
  const match = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([\d.]+))?\s*\)/.exec(s)
  if (!match) return
  const hex =
    '#' +
    match
      .slice(1, 4)
      .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0'))
      .join('')
  return { hex, alpha: Math.min(1, num(match[4], 1)) }
}
function readableInk(bg: string, ink?: string) {
  function luminance(hex: string) {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const a = luminance(bg) + 0.05,
    b = ink ? luminance(ink) + 0.05 : 0
  if (ink && Math.max(a, b) / Math.min(a, b) >= 4.5) return ink
  return a / 0.05 >= 1.05 / a ? '#000000' : '#ffffff'
}

const blocks = new Set('div p li ul ol h1 h2 h3 h4 h5 h6 pre section article tr blockquote'.split(' '))
const ignored = new Set('script style template noscript head iframe object svg math'.split(' '))
type Font = {
  fontSize?: number
  fontFamily?: string
  fontWeight?: string
  textAlign?: string
  textColor?: string
}

function fontStyle(attrs: Row, base: Font = {}): Font {
  const font = { ...base }
  const size = num(attrs.fontSize)
  if (size > 0) font.fontSize = Math.min(size, 256)
  const family = str(attrs.fontFamily || attrs.face)
  if (family && /^[\p{L}\p{N}\s,'"\-]{1,200}$/u.test(family)) font.fontFamily = family
  if (/^(?:bold|normal|[1-9]00)$/.test(key(attrs.fontWeight))) font.fontWeight = key(attrs.fontWeight)
  if (/^(?:left|right|start|end|center|justify)$/.test(str(attrs.textAlign)))
    font.textAlign = attrs.textAlign
  const ink = color(attrs.color)
  if (ink) font.textColor = ink.hex
  return font
}

// Never attach legacy HTML to the DOM. Preserve block breaks and links, using the most
// substantial run for card-level typography instead of the empty spans left by the editor.
function richText(html: string) {
  const stack: Font[] = [],
    links = new Set<string>()
  let body = '',
    hidden = 0,
    longest = 0,
    font: Font = {}
  function line() {
    if (body && !body.endsWith('\n')) body += '\n'
  }
  new Parser({
    onopentag(tag, attrs) {
      if (hidden || ignored.has(tag)) {
        hidden++
        return
      }
      if (blocks.has(tag)) line()
      if (tag === 'br') body += '\n'
      if (tag === 'li') body += '• '
      const href = tag === 'a' && web(attrs.href)
      if (href) links.add(href)
      const fields: Row = { face: attrs.face, color: attrs.color }
      if (tag === 'b' || tag === 'strong') fields.fontWeight = 'bold'
      for (const rule of str(attrs.style).split(';')) {
        const [name, value] = rule.split(':')
        if (!value) continue
        const prop = name
          .trim()
          .toLowerCase()
          .replace(/-([a-z])/g, (_, c) => c.toUpperCase())
        if (['fontSize', 'fontWeight', 'fontFamily', 'textAlign', 'color'].includes(prop))
          fields[prop] = value.trim()
      }
      stack.push(fontStyle(fields, stack.at(-1)))
    },
    onclosetag(tag) {
      if (hidden) {
        hidden--
        return
      }
      if (blocks.has(tag)) line()
      stack.pop()
    },
    ontext(text) {
      if (hidden) return
      const s = text.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ')
      body += s
      const weight = s.trim().length,
        current = stack.at(-1)
      if (weight > longest && current && Object.keys(current).length) {
        longest = weight
        font = current
      }
    },
  }).end(html)
  const plain = body
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { body: plain, font, links: [...links] }
}

function note(c: Card, r: Row, task: boolean) {
  const html = task ? str(r.textHtml || r.html) : str(r.content)
  const { body, font, links } = richText(flag(r.hasPlaceholder) ? '' : html)
  c.body = body || (flag(r.hasPlaceholder) ? '' : str(r.text ?? r.textPlain))
  if (task) c.done = flag(r.checked)
  if (links.length) c.url = links[0]
  const style = r.style ?? {}
  const bg = color(r.bg ?? style.background ?? style.backgroundColor)
  const ink = color(r.color ?? style.color)?.hex ?? font.textColor
  const meta: Row = { ...fontStyle(r.textStyle ?? style), ...font }
  if (links.length) meta.links = links
  if (bg) {
    c.color = bg.hex
    meta.bgAlpha = Math.max(0, Math.min(1, num(r.bgAlpha, bg.alpha)))
    meta.textColor = readableInk(bg.hex, ink)
    if (ink && meta.textColor !== ink) meta.originalTextColor = ink
  } else if (ink) meta.textColor = ink
  const border = color(r.border ?? style.borderColor)
  if (border) {
    meta.borderColor = border.hex
    meta.borderAlpha = border.alpha
  }
  if (num(r.fontSize) > 0) meta.fontSize = Math.min(num(r.fontSize), 256)
  c.meta = meta
}

const mediaKinds = ['image', 'video', 'audio', 'pdf'] as const
function embeddedType(data: string): Card['mediaType'] {
  // Match the formats that importAssets can store. Invalid or stale URLs leave
  // a card that can be relinked, with a warning during import.
  const match =
    /^data:(image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)|(?:video|audio)\/[a-z\d.+-]+|application\/pdf)(?:;charset=[\w-]+)?;base64,/i.exec(
      data,
    )
  if (!match) return
  const payload = data.slice(match[0].length)
  if (!payload || payload.length % 4 || !/^[A-Za-z\d+/]+={0,2}$/.test(payload)) return
  const mime = match[1].toLowerCase()
  return mime === 'application/pdf' ? 'pdf' : mediaKinds.find((k) => mime.startsWith(k + '/'))
}
function node(c: Card, r: Row, warnings: string[]) {
  const info = r.meta ?? {},
    legacyKind = str(r.kind).toLowerCase()
  const asset = str(r.assetUrl ?? r.src).trim()
  const embedded = embeddedType(asset)
  const type = embedded || mediaKinds.find((k) => k === legacyKind)
  const meta: Row = { legacyKind }
  if (type) {
    c.kind = type
    c.mediaType = type
  }
  if (str(info.file?.name)) meta.fileName = info.file.name
  if (typeof info.file?.size === 'number') meta.fileSize = info.file.size
  if (str(info.file?.type)) meta.mimeType = info.file.type
  if (num(info.dimensions?.w) > 0) meta.width = num(info.dimensions.w)
  if (num(info.dimensions?.h) > 0) meta.height = num(info.dimensions.h)
  for (const k of ['platform', 'videoId', 'tweetId', 'domain', 'start', 'destination']) {
    if (str(info[k])) meta[k] = info[k]
  }
  const embed = web(info.embedUrl),
    assetUrl = web(asset)
  if (embed) meta.embedUrl = embed
  if (embedded) c.media = asset
  const original = web(info.originalUrl) || web(info.fullUrl)
  const url = (type ? assetUrl : original) || assetUrl || original || web(info.src) || embed
  if (url) c.url = url
  if (!url && legacyKind === 'youtube' && /^[\w-]{11}$/.test(str(info.videoId)))
    c.url = 'https://www.youtube.com/watch?v=' + info.videoId
  if (!c.title) c.title = meta.fileName || meta.domain || legacyKind || 'Source'
  if (legacyKind === 'map') c.body = [meta.start, meta.destination].filter(Boolean).join(' → ')
  if (!c.media && !c.url) {
    c.body ||= 'The original file or URL is unavailable. Reattach it to this card.'
    warnings.push(`The file or URL on card ${c.id} is missing or unsupported. You can reattach it.`)
  }
  c.meta = meta
}

function timeline(c: Card, r: Row, groups: Set<string>, warnings: string[]) {
  const vertical = r.direction === 'v'
  const radius = positive(r.markRadius, 12)
  const markers = rows(r.timestamps, warnings, 'marker')
  const allocate = idAllocator(markers.map((m) => key(m.id)))
  const timestamps = markers.map((m, i) => {
    const link = key(m.linkedGroupId),
      size = positive(m.size, 2 * radius)
    if (link && !groups.has(link))
      warnings.push(`A marker on timeline ${c.id} refers to missing group ${link}.`)
    return {
      id: allocate(key(m.id), c.id + '-mark-' + (i + 1)),
      x: num(m.x, vertical ? (c.w - size) / 2 : 0),
      y: num(m.y, vertical ? 0 : (c.h - size) / 2),
      size,
      linkedGroupId: groups.has(link) ? link : null,
    }
  })
  c.color = color(r.stroke)?.hex ?? '#3b82f6'
  c.meta = {
    direction: vertical ? 'v' : 'h',
    timestamps,
    markRadius: radius,
    stroke: c.color,
    strokeWidth: positive(r.strokeWidth, vertical ? c.w : c.h),
    pattern: r.pattern === 'dashed' ? 'dashed' : 'solid',
    markShape: ['bar', 'diamond', 'triangle', 'square'].includes(r.markShape) ? r.markShape : 'circle',
  }
  for (const k of ['fill', 'markFill', 'border']) {
    const value = color(r[k])
    if (value) {
      c.meta[k] = value.alpha ? value.hex : 'transparent'
      c.meta[k + 'Alpha'] = value.alpha
    }
  }
}

function rows(value: any, warnings: string[], label: string): Row[] {
  if (value == null) return []
  const valid = Array.isArray(value) ? value.filter(record) : []
  if (!Array.isArray(value) || valid.length !== value.length)
    warnings.push(`Skipped invalid ${label} data.`)
  return valid
}

// Reserve explicit IDs up front. Otherwise a synthesized ID could steal a later
// card's wire or timeline link when a board contains duplicate or missing IDs.
function idAllocator(originals: string[]) {
  const reserved = new Set(originals),
    used = new Set<string>(),
    next = new Map<string, number>()
  return (preferred: string, fallback: string) => {
    const base = preferred || fallback
    let id = base,
      suffix = next.get(base) ?? 2
    while (used.has(id) || (id !== preferred && reserved.has(id))) id = base + '-' + suffix++
    next.set(base, suffix)
    used.add(id)
    return id
  }
}

export function importLegacy(raw: any, filename: string): ImportResult {
  const d = payload(raw)
  if (!d) throw new Error('This file is not a BlankSpace 4.x board.')
  const cards: Card[] = [],
    edges: Edge[] = [],
    warnings: string[] = []
  const groups = new Set<string>()
  const title =
    str(raw.name || d.name || d.title).trim() ||
    filename
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.json$/i, '') ||
    'Imported board'
  const result: ImportResult = {
    cards,
    edges,
    title,
    warnings,
    source: 'BlankSpace ' + (key(d.version) || '4.x'),
  }
  const origin = point(d.viewport?.origin)
  if (origin) result.viewport = { ...origin, zoom: positive(d.viewport.zoom, 1) }

  const kinds = {
    groups: 'group',
    nodes: 'source',
    textboxes: 'note',
    checklists: 'task',
    timelines: 'timeline',
  } as const
  const data = lists.map((list) => ({ list, items: rows(d[list], warnings, list) }))
  const oldId = (r: Row) => key(r.id ?? r.nodeId ?? r.nid)
  const ids = data.flatMap(({ items }) => items.map(oldId)).filter(Boolean)
  const endpoints = new Set(ids),
    cardId = idAllocator(ids)
  for (const { list, items } of data) {
    for (const [i, r] of items.entries()) {
      const prev = oldId(r)
      const id = cardId(prev, 'legacy-' + list + '-' + (i + 1))
      if (prev && prev !== id)
        warnings.push(`Duplicate card ID ${prev} renamed to ${id}. Links keep the first card.`)
      const vertical = list === 'timelines' && r.direction === 'v'
      const [w, h] =
        list === 'timelines'
          ? vertical
            ? [6, 300]
            : [300, 6]
          : list === 'groups'
            ? [420, 280]
            : list === 'checklists'
              ? [160, 46]
              : [268, 176]
      const c: Card = {
        id,
        kind: kinds[list],
        title: str(r.title),
        body: '',
        locked: flag(r.locked),
        x: num(r.x ?? r.left),
        y: num(r.y ?? r.top),
        w: positive(r.w ?? r.width, w),
        h: positive(r.h ?? r.height, h),
      }
      if (list === 'groups') {
        groups.add(id)
        c.color = color(r.color)?.hex ?? '#3b82f6'
      } else {
        if (list === 'nodes') node(c, r, warnings)
        if (list === 'timelines') timeline(c, r, groups, warnings)
        if (list === 'textboxes' || list === 'checklists') note(c, r, list === 'checklists')
        const parent = key(r.parentId ?? r.groupId)
        if (groups.has(parent)) c.parentId = parent
      }
      cards.push(c)
    }
  }

  // v4 groups were free-standing rectangles. Resolve overlaps by smallest enclosing area.
  const frames = cards.filter((c) => c.kind === 'group').sort((a, b) => a.w * a.h - b.w * b.h)
  for (const c of cards) {
    if (c.kind === 'group' || c.parentId) continue
    const x = c.x + c.w / 2,
      y = c.y + c.h / 2
    const frame = frames.find((g) => x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h)
    if (frame) c.parentId = frame.id
  }

  const wires = rows(d.wires, warnings, 'wire')
  const edgeId = idAllocator(wires.map((w) => key(w.id)))
  for (const [i, wire] of wires.entries()) {
    const from = key(wire.fromId ?? wire.source ?? wire.from),
      to = key(wire.toId ?? wire.target ?? wire.to)
    if (!endpoints.has(from) || !endpoints.has(to) || from === to) {
      warnings.push(`Skipped invalid connection ${i + 1} (${from} → ${to}).`)
      continue
    }
    const id = edgeId(key(wire.id), 'legacy-wire-' + (i + 1))
    const edge: Edge = { id, from, to }
    if (str(wire.label)) edge.label = wire.label
    for (const p of ['c1', 'c2'] as const) {
      const control = point(wire[p])
      if (control) edge[p] = control
    }
    edges.push(edge)
  }
  return result
}
