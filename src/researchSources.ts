import { web, type Card, card } from './model'
import type { WebLink } from './personal.mjs'

export type Format = 'Web' | 'PDF' | 'Document' | 'Image' | 'YouTube'
export type Resource = {
  format: Format
  url: string
  key: string
  preview?: string
  video?: string
  page?: number
}

export function resource(link: WebLink): Resource | undefined {
  const url = web(link.url)
  if (!url) return
  const u = new URL(url),
    host = u.hostname.toLowerCase().replace(/^www\./, '')
  const local =
    /^(?:localhost$|.*\.localhost$|.*\.local$|\[|0\.|127\.|10\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(
      host,
    )
  const safe = u.protocol === 'https:' && !u.port && !local
  const canonical = new URL(url)
  for (const key of [...canonical.searchParams.keys()])
    if (/^(?:utm_.*|fbclid|trk|gclid|mc_eid|mc_cid)$/i.test(key)) canonical.searchParams.delete(key)
  canonical.pathname = canonical.pathname.replace(/%[0-9a-f]{2}/gi, (code) => {
    const char = String.fromCharCode(parseInt(code.slice(1), 16))
    return /[a-z0-9_.~()-]/i.test(char) ? char : code.toUpperCase()
  })
  const key = canonical.href.replace(/\/$/, '')
  const value: Resource = { url, key, format: 'Web' }
  let path = u.pathname
  try {
    path = decodeURIComponent(path)
  } catch {
    return value
  }
  if (safe) {
    const id =
      host === 'youtu.be'
        ? path.slice(1).split('/')[0]
        : /^(?:m\.|music\.)?youtube\.com$|^youtube-nocookie\.com$/.test(host)
          ? path === '/watch'
            ? u.searchParams.get('v')
            : /^\/(?:shorts|embed|live)\/([^/]+)/.exec(path)?.[1]
          : null
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      const t = u.searchParams.get('t') || u.searchParams.get('start') || ''
      return {
        ...value,
        format: 'YouTube',
        key: 'yt:' + id + ':' + t,
        video: id,
        preview: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      }
    }
    if (
      /(?:\.pdf|\/pdf)\/?$/i.test(path) ||
      [...u.searchParams].some(
        ([k, v]) => /^(?:file|filename|download|document)$/i.test(k) && /\.pdf$/i.test(v),
      )
    ) {
      const number = Number(/^#page=(\d+)/i.exec(u.hash)?.[1])
      return {
        ...value,
        format: 'PDF',
        page: Number.isSafeInteger(number) && number > 0 && number <= 100000 ? number : 1,
      }
    }
    if (
      host === 'commons.wikimedia.org' &&
      /^\/wiki\/File:/i.test(path) &&
      link.preview &&
      /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[^?#]+\.(?:jpe?g|png|webp)$/i.test(
        link.preview,
      )
    )
      return { ...value, format: 'Image', preview: link.preview }
    const commons =
      host === 'commons.wikimedia.org' && /^\/wiki\/File:([^/]+\.(?:png|jpe?g|webp|gif))$/i.exec(path)
    if (commons)
      return {
        ...value,
        format: 'Image',
        key: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(commons[1].replaceAll(' ', '_')),
        preview:
          'https://commons.wikimedia.org/wiki/Special:FilePath/' +
          encodeURIComponent(commons[1].replaceAll(' ', '_')) +
          '?width=800',
      }
    if (
      link.preview &&
      /^https:\/\/api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/$/.test(link.preview)
    )
      return { ...value, format: 'Image', preview: link.preview }
    if (/\.(?:png|jpe?g|webp|gif|avif)$/i.test(path) && !/^\/wiki\//.test(path))
      return { ...value, format: 'Image', preview: url }
  }
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|odt|epub)$/i.test(path) || host === 'docs.google.com')
    value.format = 'Document'
  return value
}

// Keep distinct page anchors on cards, count underlying documents for search quotas.
export function recordKey(l: WebLink) {
  const r = resource(l)
  if (!r) return ''
  if (r.video) return 'yt:' + r.video
  const u = new URL(r.key)
  u.hash = ''
  if (/(^|\.)trip\.com$/.test(u.hostname)) {
    const post = /(?:\/post\/|[-/])(\d{6,})(?:[/-]|$)/.exec(u.pathname)
    if (post) return 'trip:' + post[1]
  }
  if (u.hostname === 'www.abs.org.sg') u.hostname = 'abs.org.sg'
  if (['www.police.gov.sg', 'www.pdpc.gov.sg'].includes(u.hostname)) u.pathname = u.pathname.toLowerCase()
  if (u.hostname === 'www.elitigation.sg')
    u.pathname = u.pathname.replace(/^\/gd\/gd\/([^/]+)\/pdf$/i, '/gd/s/$1')
  return u.href
}
export function coverage(links: WebLink[]) {
  const count: Record<Format, number> = { Web: 0, PDF: 0, Document: 0, Image: 0, YouTube: 0 }
  const seen = new Set<string>()
  for (const link of [...links].sort(
    (a, b) => Number(resource(b)?.format === 'PDF') - Number(resource(a)?.format === 'PDF'),
  )) {
    const entry = resource(link)
    if (!entry || seen.has(recordKey(link))) continue
    seen.add(recordKey(link))
    count[entry.format]++
  }
  return count
}
export function sourceCard(link: WebLink, ref: string, date?: string): Card {
  const item = resource(link)!
  const { url, format, preview, page } = item
  const title = (link.title || new URL(url).hostname).replace(/\s+/g, ' ').trim()
  const meta: Record<string, unknown> = {
    researchSource: format,
    verification: 'Unchecked',
    accessedOn: date,
    sourcePage: url,
    reference: ref,
  }
  const lead = link as import('./mediaScout').MediaLead
  if (lead.publisher && web(lead.publisher)) meta.sourcePage = web(lead.publisher)
  if (lead.state)
    Object.assign(meta, {
      assetState: lead.state,
      matchedBy: lead.matchedBy,
      previewWidth: lead.width,
      previewHeight: lead.height,
    })
  const common = { title: (ref + ' ' + title).trim(), body: '', url, meta, w: 322, tags: [format] }
  if (format === 'PDF')
    return card({
      ...common,
      kind: 'pdf',
      mediaType: 'pdf',
      h: 250,
      meta: { ...meta, page: String(page) },
    })
  if (format === 'Image')
    return card({
      ...common,
      kind: 'image',
      mediaType: 'image',
      url: preview,
      h: 268,
      meta: { ...meta, credit: link.credit, licence: link.licence, licenceURL: web(link.licenceURL) },
    })
  if (format === 'YouTube') return card({ ...common, kind: 'video', h: 274 })
  return card({ ...common, kind: 'source', h: 178, color: '#ffffff' })
}

export function youtubeStart(url: string) {
  const u = new URL(url),
    value = u.searchParams.get('t') || u.searchParams.get('start') || ''
  if (/^\d{1,6}$/.test(value)) return Number(value)
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,2})m)?(?:(\d{1,4})s)?$/.exec(value)
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0
}
