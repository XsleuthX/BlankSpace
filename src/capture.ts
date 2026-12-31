import { type Kind, type Card, web, titleOf } from './model'
import { seconds } from './nodes'
type Media = NonNullable<Card['mediaType']>
const media = ['image', 'video', 'audio', 'pdf'] as const
export const isMedia = (kind: Kind): kind is Media => media.some((m) => m === kind)
export const sizeFor = (kind: Media) =>
  ({
    image: { w: 300, h: 240 },
    video: { w: 344, h: 263 },
    audio: { w: 320, h: 175 },
    pdf: { w: 362, h: 405 },
  })[kind]
export function mediaKind(name: string): Media | undefined {
  const ext = name.split(/[?#]/)[0].toLowerCase()
  if (/\.(jpe?g|webp|png|gif|avif|bmp)$/.test(ext)) return 'image'
  if (/\.(webm|mp4|mov|m4v|ogv)$/.test(ext)) return 'video'
  if (/\.(aac|mp3|m4a|ogg|oga|opus|flac|wav)$/.test(ext)) return 'audio'
  if (/\.pdf$/.test(ext)) return 'pdf'
}
export function fileKind(file: Pick<File, 'type' | 'name'>) {
  if (file.type === 'application/pdf') return 'pdf'
  const type = file.type.split('/')[0]
  if (type === 'image' || type === 'video' || type === 'audio') return type
  if (!file.type || file.type === 'application/octet-stream') return mediaKind(file.name)
}
export function localDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}
export function linkFields(kind: Kind, url: string, c?: Card): Partial<Card> {
  const valid = web(url)
  if (!valid) return { url: undefined, ...(!c?.assetId && isMedia(kind) ? { mediaType: undefined } : {}) }
  const u = new URL(valid)
  const filename = u.pathname.split('/').pop()
  let name = filename
  try {
    name = decodeURIComponent(filename || '')
  } catch {}
  const title = c?.title || (isMedia(kind) && name ? name : u.hostname.replace(/^www\./, ''))
  const patch: Partial<Card> = { url: valid, title }
  if (isMedia(kind) && !c?.assetId) patch.mediaType = kind
  if (kind === 'source' || kind === 'reference')
    patch.meta = { ...c?.meta, accessedOn: c?.meta?.accessedOn || localDay() }
  return patch
}
export function checkItems(raw: string) {
  const lines = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const tasks = lines.map((line) =>
    line
      .replace(/^([-*•]|\d+[.)])\s+/, '')
      .replace(/^\[([ xX])\]\s*/, (_, v) => (v === ' ' ? '[ ] ' : '[x] ')),
  )
  return tasks.map((s) => (/^\[[x ]\] /.test(s) ? s : '[ ] ' + s)).join('\n')
}
export function excerpt(raw: string): Partial<Card> {
  const lines = raw.trim().split(/\r?\n/)
  if (/^\d+$/.test(lines[0]) && lines[1]?.includes('-->')) lines.shift()
  const stamps = /^([\d:.,]+)\s*(?:-->|–|—|-)\s*([\d:.,]+)(?:\s+|$)/.exec(lines[0] || '')
  const start = stamps && seconds(stamps[1]),
    end = stamps && seconds(stamps[2])
  if (
    stamps &&
    start != null &&
    end != null &&
    end > start &&
    lines.slice(1).every((l) => !l.includes('-->'))
  ) {
    lines[0] = lines[0].slice(stamps[0].length)
    return { start, end, body: lines.join('\n').trim() }
  }
  return { body: raw }
}
export function initialContent(kind: Kind, raw: string): Partial<Card> {
  const t = raw.trim()
  if (!t) return {}
  const url = web(t)
  if (url && !/\s/.test(t) && (isMedia(kind) || kind === 'source' || kind === 'reference'))
    return linkFields(kind, url)
  if (kind === 'task') {
    const body = checkItems(t)
    return { body, done: body.split('\n').every((l) => l.startsWith('[x]')) }
  }
  if (kind === 'quote' || kind === 'clip') return excerpt(t)
  if (isMedia(kind) || ['source', 'reference', 'group', 'timeline', 'scene'].includes(kind)) {
    const [title, ...rest] = t.split(/\r?\n/)
    return { title, body: rest.join('\n') }
  }
  return { body: t }
}
export function suggestKind(raw: string): Kind {
  const t = raw.trim(),
    url = web(t)
  if (url && !/\s/.test(t)) return mediaKind(new URL(url).pathname) || 'source'
  if (excerpt(t).start != null) return 'quote'
  if (/^([-*•]\s+)?\[[xX ]\]/.test(t)) return 'task'
  return 'note'
}
export function borrowedMedia(c: Card, src: Card): Partial<Card> {
  if (
    !['quote', 'clip'].includes(c.kind) ||
    !['video', 'audio'].includes(src.mediaType || '') ||
    src.id === c.id
  )
    return {}
  const grow = src.mediaType === 'video'
  const { sourceId, assetName, duration, posterId, ...keep } = c.meta || {}
  return {
    mediaType: src.mediaType,
    assetId: src.assetId,
    media: undefined,
    url: src.assetId ? c.url : src.url,
    speaker: c.speaker || src.speaker,
    w: Math.max(324, c.w),
    h: Math.max(grow ? 320 : 236, c.h),
    meta: {
      ...keep,
      duration: src.meta?.duration,
      posterId: src.meta?.posterId,
      sourceId: src.id,
      assetName: titleOf(src),
    },
  }
}
export function attachedFields(c: Card, n: Card): Partial<Card> {
  const { duration, width, height, assetName, sourceId, posterId, provenance, sourcePage, credit, licence, model, generatedAt, prompt, researchSource, ...keep } = c.meta || {}
  const title = c.title && c.title !== assetName ? c.title : n.title
  const resize = n.mediaType === 'video' || n.mediaType === 'audio'
  return {
    title,
    assetId: n.assetId,
    mediaType: n.mediaType,
    media: undefined,
    ...(isMedia(c.kind) ? { url: undefined } : {}),
    ...(resize
      ? { w: Math.max(c.w, n.w), h: Math.max(c.h, n.h + (['quote', 'clip'].includes(c.kind) ? 56 : 0)) }
      : {}),
    meta: { ...keep, ...n.meta, assetName: n.title },
  }
}
// Metadata is read locally. A corrupt or unsupported file must not leave the picker stuck.
export function measureFile(file: File, kind: Media): Promise<Record<string, number>> {
  if (kind === 'pdf') return Promise.resolve({})
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const el = kind === 'image' ? new Image() : document.createElement(kind)
    const done = () => {
      clearTimeout(timer)
      const values: Record<string, number> = {}
      const w =
        el instanceof HTMLImageElement
          ? el.naturalWidth
          : el instanceof HTMLVideoElement
            ? el.videoWidth
            : 0
      const h =
        el instanceof HTMLImageElement
          ? el.naturalHeight
          : el instanceof HTMLVideoElement
            ? el.videoHeight
            : 0
      if (w && h) {
        values.width = w
        values.height = h
      }
      if (el instanceof HTMLMediaElement && Number.isFinite(el.duration) && el.duration > 0)
        values.duration = Math.round(el.duration * 1000) / 1000
      el.onerror = null
      el.onload = null
      el.onloadedmetadata = null
      el.removeAttribute('src')
      URL.revokeObjectURL(url)
      resolve(values)
    }
    const timer = setTimeout(done, 3500)
    if (el instanceof HTMLMediaElement) {
      el.preload = 'metadata'
      el.onloadedmetadata = done
    } else el.onload = done
    el.onerror = done
    el.src = url
  })
}

export function documentQuote(src: Card, body: string, page: number): Partial<Card> {
  const title = titleOf(src) + ' · p. ' + page
  return { body, title, url: src.url, meta: { sourceId: src.id, page, attribution: title } }
}
