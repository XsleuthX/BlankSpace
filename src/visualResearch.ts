import { Parser } from 'htmlparser2'
import { web } from './model'
import { resource } from './researchSources'
import { publicTerms, related, type MediaLead } from './mediaScout'
import type { WebLink } from './personal.mjs'

// Only fetch a page the user explicitly approved. No cookies, redirects, scripts,
// HTML rendering, proxy or automatic requests to hosts named inside an article.
export function publisherPage(raw: string) {
  const url = web(raw)
  if (!url || url.length > 650) return ''
  const u = new URL(url)
  for (const key of [...u.searchParams.keys()]) if (/^utm_/i.test(key)) u.searchParams.delete(key)
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.search ||
    !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) ||
    /\.(?:local|localhost|internal|home|lan|test)$/i.test(u.hostname)
  )
    return ''
  u.hash = ''
  return u.href
}
export function publisherImages(page: WebLink, html: string) {
  const from = publisherPage(page.url)
  const hits: WebLink[] = []
  if (!from) return hits
  let cover = '',
    desc = ''
  const add = (src: string, alt: string) => {
    if (!src || hits.length >= 24) return
    try {
      const url = publisherPage(new URL(src, from).href)
      if (
        !url ||
        new URL(url).origin !== new URL(from).origin ||
        resource({ url, title: '' })?.format !== 'Image' ||
        /logo|sprite|favicon|avatar|banner|pixel|badge|tracking/i.test(url + ' ' + alt) ||
        hits.some((x) => x.url === url)
      )
        return
      hits.push({
        url,
        title: (alt.trim() || page.title).slice(0, 150),
        credit: new URL(from).hostname + ' · verify creator',
        licence: 'Publisher reference only · check permission',
      })
    } catch {}
  }
  const parser = new Parser({
    onopentag(name, a) {
      if (name === 'meta') {
        const prop = a.property || a.name
        if (prop === 'og:image') cover = a.content || ''
        if (prop === 'og:image:alt') desc = a.content || ''
      }
      if (name === 'img' && a.alt) add(a.src || a['data-src'], a.alt)
    },
  })
  parser.end(html.slice(0, 450000))
  add(cover, desc)
  return hits
}
async function capped(r: Response, limit: number) {
  const reader = r.body?.getReader()
  if (!reader || !r.ok || Number(r.headers.get('content-length')) > limit) throw Error('Preview unavailable')
  const parts: BlobPart[] = []
  let n = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      n += value.length
      if (n > limit) throw Error('Too large')
      parts.push(new Uint8Array(value))
    }
  } finally {
    await reader.cancel()
  }
  return new Blob(parts, { type: r.headers.get('content-type') || '' })
}
export async function fromPublisher(
  page: WebLink,
  terms: string[],
  signal: AbortSignal,
): Promise<MediaLead[]> {
  const url = publisherPage(page.url)
  if (!url) return []
  const options: RequestInit = {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
  }
  const response = await fetch(url, options)
  if (!/^text\/html\b/i.test(response.headers.get('content-type') || '')) return []
  const picks = publisherImages(page, await (await capped(response, 450000)).text())
    .filter((x) => terms.some((q) => related(q, x.title)))
    .slice(0, 2)
  const results: MediaLead[] = []
  for (const x of picks) {
    try {
      const res = await fetch(x.url, options)
      if (!/^image\/(jpeg|png|webp|avif)\b/i.test(res.headers.get('content-type') || '')) continue
      const img = await createImageBitmap(await capped(res, 4500000))
      if (img.width >= 320 && img.height >= 180)
        results.push({ ...x, width: img.width, height: img.height, publisher: url, state: 'Photo loaded' })
      img.close()
    } catch {
      signal.throwIfAborted()
    }
  }
  return results
}
export function shortQueries(q: string, local = '', short = '') {
  if (!publicTerms(q)) return []
  const normalized = q
    .replace(
      /\b(press|image|photographs?|reference|file|photos?|official|visit|pictorial|images?|picture|footage|stock|city|tourism|department|illustration|beautiful|a|and|the|of|in|at|on|for|by|km)\b|\b\d+(\.\d+)?\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
  const compact = normalized.split(' ').slice(0, 4).join(' ')
  const shortName = normalized
    .split(' ')
    .filter((x) => !/^\d+$/.test(x))
    .slice(-3)
    .join(' ')
  const phrase = normalized.match(/(?:\p{Lu}[\p{L}’-]+\s+){1,3}\p{Lu}[\p{L}’-]+/u)?.[0]
  return [
    ...new Set(
      [local, short, compact, shortName, phrase || '']
        .map((x) => x.trim())
        .filter((x) => publicTerms(x) && x !== q && x.length <= 65),
    ),
  ].slice(0, 2)
}
const dawn = /\b(dawn|morning|sunrise)\b|sáng|bình minh|朝|早晨/iu
const dark = /\b(night|sunset|dusk|evening)\b|đêm|hoàng hôn|夜/iu
export function rank(l: MediaLead, q: string, terms: string[], frame = '') {
  if ((dawn.test(q) && !dawn.test(l.title)) || (dark.test(q) && !dark.test(l.title))) return -1
  if (/\b(map|cartography)\b|bản đồ|地图/i.test(q) && !/\b(map|cartography)\b|bản đồ|地图/i.test(l.title))
    return -1
  const match = terms.some((s) => related(s, l.title))
  if (!match && l.state === 'Photo loaded') return -1
  let score = match ? 10 : 0
  if (l.state === 'PDF header checked') score += 8
  if (l.state === 'Thumbnail loaded') score += 2
  if (URL.canParse(l.url) && /\.(?:gov|edu)(?:\.|$)|\.govt\./i.test(new URL(l.url).hostname)) score += 2
  if (related(q, l.title)) score += 3
  if (l.width && l.height) {
    const ratio = l.width / l.height
    if (ratio > 4 || ratio < 0.26) return -1
    if (frame === 'wide' || frame === 'portrait')
      score += (frame === 'wide' ? ratio >= 1.3 : ratio < 0.9) ? 4 : -2
    if (l.width >= 600) score++
  }
  if (l.credit && !/unknown|check|verify/i.test(l.credit)) score++
  if (l.licence && !/check|permission|unknown/i.test(l.licence)) score += 2
  if (l.publisher) score++
  return score
}

// We may offer a location reference when the shot's time of day is unknown.
// Never substitute the opposite time, a generic map or a different subject.
export function referenceOnly(l: MediaLead, q: string) {
  if (
    l.state !== 'Photo loaded' ||
    dawn.test(l.title) ||
    dark.test(l.title) ||
    (!dawn.test(q) && !dark.test(q))
  )
    return false
  const subject = q
    .replace(dawn, ' ')
    .replace(dark, ' ')
    .replace(
      /\b(?:wide|portrait|view|from|the|at|of|in|sky|shot|light|photograph|reflection|and|photo)\b/gi,
      ' ',
    )
    .trim()
  return subject.length >= 4 && rank(l, subject, [subject]) >= 0
}

// A successful range check is weaker than loading or reading the PDF.
// Restricted to the exact publisher link approved in the public search review.
export async function publisherPDF(page: WebLink, signal: AbortSignal): Promise<MediaLead[]> {
  const url = publisherPage(page.url)
  if (!url || resource(page)?.format !== 'PDF') return []
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
    headers: { Range: 'bytes=0-511' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  })
  const reader = response.body?.getReader()
  if (!reader) return []
  try {
    if (!response.ok || !/^application\/pdf\b/i.test(response.headers.get('content-type') || '')) return []
    const header = new Uint8Array(512)
    let used = 0
    while (used < header.length) {
      const { value, done } = await reader.read()
      if (done) break
      const bytes = value.subarray(0, header.length - used)
      header.set(bytes, used)
      used += bytes.length
      if (new TextDecoder().decode(header.subarray(0, used)).includes('%PDF-'))
        return [{ ...page, state: 'PDF header checked' }]
    }
    return []
  } finally {
    await reader.cancel()
  }
}
