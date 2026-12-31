import { card, bounds, uid, web, type Board } from './model'
import { sourceCard, resource } from './researchSources'
import type { WebLink } from './personal.mjs'

export function readPhotos(data: any) {
  if (!Array.isArray(data?.results)) throw Error('Image search is temporarily unavailable.')
  const hits: WebLink[] = []
  const seen = new Set()
  for (const item of data.results.slice(0, 20)) {
    const url = web(item?.foreign_landing_url)
    if (
      !item ||
      !url.startsWith('https://') ||
      !/^[-0-9a-f]{36}$/.test(item.id) ||
      seen.has(url) ||
      item.mature === true
    )
      continue
    const title = String(item.title || 'Photograph').slice(0, 140)
    if (seen.has(title + '|' + item.creator)) continue
    hits.push({
      url,
      title,
      credit: String(item.creator || 'Unknown creator').slice(0, 100),
      preview: 'https://api.openverse.org/v1/images/' + item.id + '/thumb/',
      licence:
        String(item.license || 'Check terms').toUpperCase() +
        ' ' +
        String(item.license_version || '').slice(0, 12),
      licenceURL: web(item.license_url),
    })
    seen.add(url)
    seen.add(title + '|' + item.creator)
  }
  return hits
}
export async function findPhotos(text: string, signal: AbortSignal) {
  const q = text.trim()
  if (!q || q.length > 140 || /sk-[a-z\d_-]{10,}|https?:\/\/|@/i.test(q))
    throw Error('Use short public keywords only.')
  const response = await fetch(
    'https://api.openverse.org/v1/images/?' +
      new URLSearchParams({ q, page_size: '12', mature: 'false' }),
    {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
    },
  )
  if (!response.ok) throw Error('Photo search unavailable. Try again later.')
  return readPhotos(await response.json())
}

export function addPhotos(b: Board, query: string, items: WebLink[], anchorId?: string) {
  const known = new Set(b.cards.map((c) => web(c.meta?.sourcePage || c.url)))
  const added = items
    .filter((l) => {
      if (!web(l.url) || known.has(web(l.url)) || resource(l)?.format !== 'Image') return false
      known.add(web(l.url))
      return true
    })
    .slice(0, 8)
  if (!added.length) throw Error('These photos are already on the page.')
  const rect = bounds(b.cards)
  const anchor = b.cards.find((c) => c.id === anchorId) || b.cards.find((c) => c.meta?.researchRoot)
  const group = card({
    kind: 'group',
    title: 'Photos · ' + query,
    x: rect.x + rect.w + 110,
    y: anchor?.y || 0,
    w: Math.min(added.length, 2) * 346 + 24,
    h: Math.ceil(added.length / 2) * 292 + 60,
    color: '#b69cdb',
    meta: { frameFill: '#f4eafa', frame: true, researchTopic: true },
    parentId: anchor?.id,
  })
  const photos = added.map((link, i) => ({
    ...sourceCard(link, '', new Date().toISOString().slice(0, 10)),
    groupId: group.id,
    parentId: group.id,
    x: group.x + 24 + (i % 2) * 346,
    y: group.y + 60 + Math.floor(i / 2) * 292,
  }))
  const edges = anchor
    ? [...b.edges, { id: uid(), from: anchor.id, to: group.id, label: 'Visual references' }]
    : b.edges
  return { board: { ...b, cards: [...b.cards, group, ...photos], edges }, id: group.id }
}
