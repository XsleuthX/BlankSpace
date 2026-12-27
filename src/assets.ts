import { type Card, web } from './model'
import { clock, dimensions, positive, text } from './nodes'

// Shots and excerpts can carry their own attachments. An empty media card cannot open a preview.
export function hasAsset(c: Card): boolean {
  if (!c.mediaType || !['image', 'audio', 'video', 'pdf'].includes(c.mediaType)) return false
  if (typeof c.assetId === 'string' && c.assetId.trim()) return true
  const url = c.url && web(c.url)
  return !!url && (c.mediaType !== 'pdf' || url.startsWith('https://'))
}

export function assetPage(c: Card) {
  const page = Number(text(c, 'page'))
  return Number.isFinite(page) && page >= 1 ? Math.round(page) : 1
}

function timestamp(seconds: number) {
  return clock(seconds).replace(/(\.\d*?[1-9])0+$/, '$1')
}

export function assetDuration(c: Card) {
  if (c.mediaType !== 'video' && c.mediaType !== 'audio') return ''
  const start = c.start ?? 0
  const end = c.end ?? positive(c, 'duration')
  if (end == null || !Number.isFinite(end) || !Number.isFinite(start) || start < 0 || end <= start)
    return ''
  return timestamp(Math.round((end - start) * 1000) / 1000)
}

export function assetSummary(c: Card): string {
  if (!hasAsset(c)) return ''
  const short = (key: string) => {
    const raw = text(c, key).trim().replace(/\s+/g, ' ')
    return raw.length > 40 ? raw.slice(0, 39).trimEnd() + '…' : raw
  }
  if (c.mediaType === 'pdf') return 'PDF · p. ' + assetPage(c)
  const parts = (...values: string[]) => values.filter(Boolean).join(' · ')
  if (c.mediaType === 'image') return parts('Image', dimensions(c) || short('credit'))
  const duration = assetDuration(c)
  const span =
    c.start != null && c.end != null && duration ? timestamp(c.start) + '–' + timestamp(c.end) : duration
  return c.mediaType === 'video' ? parts('Video', span, dimensions(c)) : parts('Audio', span)
}
