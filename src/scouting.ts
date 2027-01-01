import { clean, list, obj } from './design'
import { publicTerms, scout, related, type MediaLead } from './mediaScout'
import { fromPublisher, rank, shortQueries, publisherPage } from './visualResearch'
import { recordKey, resource } from './researchSources'
import type { Target } from './researchSearch'
import type { Exchange } from './conversation'
import type { WebLink, ResearchInput, ResearchAnswer } from './personal.mjs'
export type Job = {
  id: string
  query: string
  format: Target
  alternate?: string[]
  frame?: string
  page?: WebLink
  inspect?: boolean
  anchor?: string
  shot?: number
  extra?: boolean
}
export const safeJob = (j: Job) => ({
  ...j,
  query: j.query.trim(),
  alternate: j.format === 'Image' ? (j.alternate || []).filter(publicTerms).slice(0, 2) : [],
  inspect: !!j.inspect && !!j.page && j.format === 'Image',
})
export function mediaJobs(p: Record<string, unknown>, targets: Target[], keywords: string, t?: Exchange) {
  if (!publicTerms(keywords)) return []
  const jobs: Job[] = [],
    limits = { Image: 5, YouTube: 1, PDF: 1 }
  const nodes = list(p.nodes).map(obj)
  const links = t?.links || []
  const edges = list(p.connections).map(obj)
  for (const n of nodes) {
    const format = ({ image: 'Image', video: 'YouTube', pdf: 'PDF' } as Record<string, Target>)[
      String(n.type)
    ]
    if (!targets.includes(format) || limits[format] <= 0) continue
    const query = clean(n.query || n.title, 100)
    if (!publicTerms(query)) continue
    const id = clean(n.id, 48)
    const anchor = nodes.find(
      (s) =>
        s.type === 'scene' &&
        (s.id === n.target ||
          edges.some((e) => (e.from === n.id && e.to === s.id) || (e.to === n.id && e.from === s.id))),
    )
    const eligible = (l: WebLink, i: number) =>
      format === 'Image' &&
      t?.answer.includes('[W' + (i + 1) + ']') &&
      resource(l)?.format === 'Web' &&
      publisherPage(l.url)
    const page =
      links.find(
        (l, i) =>
          eligible(l, i) && list(n.refs).some((r) => String(r).replace(/[\[\]]/g, '') === 'W' + (i + 1)),
      ) || links.find((l, i) => eligible(l, i) && related(query, l.title))
    jobs.push({
      id,
      query,
      format,
      page: page && { ...page, url: publisherPage(page.url) },
      frame: clean(n.frame, 12),
      anchor: clean(anchor?.id, 48),
      shot: typeof n.shot === 'number' ? n.shot : 1,
      alternate:
        format === 'Image' ? shortQueries(query, clean(n.localQuery, 65), clean(n.shortQuery, 65)) : [],
    })
    limits[format]--
  }
  // Offer an opted-in format even if the designer omitted the corresponding node.
  // Only materialise supplementary cards after a real match.
  for (const format of targets) {
    if (
      jobs.some((j) => j.format === format) ||
      nodes.some((n) =>
        list(n.refs).some((x) => {
          const id = Number(String(x).match(/^\[?W(\d+)\]?$/)?.[1])
          const l = links[id - 1]
          return !!l && t?.answer.includes('[W' + id + ']') && resource(l)?.format === format
        }),
      )
    )
      continue
    const anchor =
      nodes.find((n) => n.type === (format === 'PDF' ? 'claim' : 'scene')) ||
      nodes.find((n) => !['source', 'image', 'pdf', 'video'].includes(String(n.type)))
    if (!anchor || nodes.length + jobs.filter((j) => j.extra).length >= 72) continue
    let id = 'visual_' + format
    while (nodes.some((n) => n.id === id)) id += '_'
    jobs.push({
      id,
      query: keywords,
      format,
      anchor: clean(anchor.id, 48),
      extra: true,
      frame: 'wide',
      alternate: format === 'Image' ? shortQueries(keywords) : [],
    })
  }
  return jobs
}
export async function pooled<T, U>(
  items: T[],
  count: number,
  fn: (x: T, i: number) => Promise<U>,
  signal: AbortSignal,
) {
  const result: U[] = []
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(count, items.length) }, async () => {
      while (next < items.length) {
        signal.throwIfAborted()
        const i = next++
        result[i] = await fn(items[i], i)
      }
    }),
  )
  signal.throwIfAborted()
  return result
}
export type Ask = (i: ResearchInput, s: AbortSignal) => Promise<ResearchAnswer>
export async function fillMedia(
  t: Exchange,
  jobs: Job[],
  ask: Ask,
  signal: AbortSignal,
  find = scout,
  existing = new Set<string>(),
) {
  const used = new Set(existing),
    assets: MediaLead[] = [],
    issues = [...(t.issues || [])]
  const cache = new Map<string, Promise<MediaLead[]>>()
  const attempt = (key: string, task: () => Promise<MediaLead[]>) => {
    if (!cache.has(key))
      cache.set(
        key,
        task().catch((e) => {
          signal.throwIfAborted()
          if (/connection changed|Remove the API key|cancelled/i.test(String(e))) throw e
          return []
        }),
      )
    return cache.get(key)!
  }
  const rows = jobs.filter((j) => publicTerms(j.query)).map(safeJob)
  const search = async (j: Job, query: string) => {
    const links = (t.links || []).filter(
      (l, i) =>
        t.answer.includes('[W' + (i + 1) + ']') &&
        resource(l)?.format === j.format &&
        related(query, l.title),
    )
    const turn = {
      question: '',
      model: '',
      page: '',
      sources: [],
      links,
      answer: links.map((_, i) => '[W' + (i + 1) + ']').join(' '),
    }
    return attempt(j.format + ':' + query, async () =>
      (await find(turn, query, [j.format], ask, signal, undefined, true)).assets.map((a) => ({
        ...a,
        matchedBy: query,
      })),
    )
  }
  const groups = await pooled(
    rows,
    3,
    async (j) => {
      const terms = [j.query, ...j.alternate]
      const [published, first] = await Promise.all([
        j.inspect && j.page
          ? attempt('page:' + j.page.url + ':' + j.query, () => fromPublisher(j.page!, terms, signal))
          : [],
        search(j, j.query),
      ])
      const candidates = [...published, ...first]
      const score = (a: MediaLead) => rank(a, j.query, terms, j.frame)
      if (j.format === 'Image' && !candidates.some((x) => !used.has(recordKey(x)) && score(x) >= 0)) {
        for (const q of j.alternate) {
          signal.throwIfAborted()
          candidates.push(...(await search(j, q)))
          if (candidates.some((x) => !used.has(recordKey(x)) && score(x) >= 0)) break
        }
      }
      return candidates.filter((x) => score(x) >= 0).sort((a, b) => score(b) - score(a))
    },
    signal,
  )
  for (const [i, j] of rows.entries()) {
    let l = groups[i].find((a) => !used.has(recordKey(a)))
    if (!l && groups[i].length && j.format === 'Image')
      for (const q of j.alternate) {
        const more = await search(j, q)
        l = more.find((x) => !used.has(recordKey(x)) && rank(x, j.query, [j.query, q], j.frame) >= 0)
        if (l) break
      }
    if (!l) {
      issues.push('No distinct match · ' + j.query)
      continue
    }
    used.add(recordKey(l))
    assets.push({ ...l, node: j.id })
  }
  signal.throwIfAborted()
  return { ...t, assets, issues }
}
export function wireMedia(p: Record<string, unknown>, jobs: Job[], assets: MediaLead[]) {
  const nodes = list(p.nodes).map(obj),
    connections = list(p.connections).map(obj)
  for (const j of jobs) {
    const hit = assets.find((x) => x.node === j.id)
    const a = nodes.find((n) => n.id === j.anchor)
    if (!hit || !a) continue
    if (j.extra && nodes.length < 72)
      nodes.push({
        id: j.id,
        type: { Image: 'image', YouTube: 'video', PDF: 'pdf' }[j.format],
        section: a.section,
        title: hit.title,
        query: j.query,
      })
    if (
      nodes.some((n) => n.id === j.id) &&
      connections.length < 120 &&
      !connections.some((e) => (e.from === j.id && e.to === a.id) || (e.from === a.id && e.to === j.id))
    )
      connections.push({
        from: j.id,
        to: a.id,
        relationship: j.format === 'PDF' ? 'Evidence lead' : 'Visual reference',
      })
  }
  return { ...p, nodes, connections }
}
