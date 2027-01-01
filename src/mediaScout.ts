import { findPhotos } from './photoResearch'
import { resource, recordKey } from './researchSources'
import { goals, formats, type Target } from './researchSearch'
import type { WebLink, ResearchAnswer, ResearchInput } from './personal.mjs'
import type { Exchange } from './conversation'
export type MediaLead = WebLink & {
  contextual?: boolean
  node?: string
  publisher?: string
  width?: number
  height?: number
  matchedBy?: string
  state: 'Photo loaded' | 'Thumbnail loaded' | 'PDF link' | 'PDF header checked'
}
export const publicTerms = (s: string) =>
  s.trim().length > 1 && s.length <= 100 && !/https?:|www\.|@|sk-|[\d]{7}|[\n\r]|[\\\/]/i.test(s)
export function suggestMedia(s: string) {
  const targets = formats.filter((t) =>
    ({
      PDF: /\bpdfs?\b|文档/i,
      YouTube: /\b(youtube|videos?|footage)\b|视频/i,
      Image: /\b(images?|photos?|photographs?)\b|图片/i,
    })[t].test(s),
  )
  if (/https?:|@|sk-/i.test(s)) return { targets, keywords: '' }
  const names = Array.from(s.matchAll(/(?<![\p{L}\d@])\p{Lu}[\p{L}’-]+(?: +\p{Lu}[\p{L}’-]+){0,4}/gu), (m) =>
    m[0].replace(/^(?:Visit|Explore|Film|Discover|Research|Find|Plan|Create|Show) +/i, ''),
  ).filter(
    (x) =>
      !/\b(One|Two|Page|Scene|Web|Timeline|Reference|Color|Palette|Group|Use|Chart|Quote|Data|Image|Video|PDF|Cite|No|Meet|Estimate|Timed|Story|Shot|Clip|Note|Audio|Task|Question|Claim|Mark|Build|Create|Plan|YouTube|Make|Find|What|How|Help|Research|Please|Travel|Itinerary)\b/i.test(
        x,
      ),
  )
  const keywords = names.sort((a, b) => b.split(' ').length - a.split(' ').length)[0] || ''
  return { targets, keywords: publicTerms(keywords) ? keywords : '' }
}
const bare = (x: unknown) =>
  String(x ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150)
const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}0-9]+/gu)
    .filter((w) => w.length >= 2)
export function related(topic: string, title: string) {
  const a = words(topic),
    b = words(title)
  return (
    a.length > 0 &&
    a.filter((x) => b.some((y) => y === x || (/[\u4e00-\u9fff]/.test(x) && y.includes(x)))).length >=
      Math.min(2, a.length)
  )
}
export function commonsResults(data: any, topic: string, pdf = false): WebLink[] {
  const result: WebLink[] = []
  for (const p of Object.values(data?.query?.pages || {}).slice(0, 10) as any[]) {
    const i = p?.imageinfo?.[0],
      m = i?.extmetadata,
      title = bare(p?.title)
        .replace(/^File:/, '')
        .replaceAll('_', ' ')
    if (!i || !related(topic, title + ' ' + bare(m?.ImageDescription?.value))) continue
    const credit = bare(m?.Artist?.value) || 'Check creator on Commons'
    if (pdf) {
      if (
        /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.pdf$/i.test(
          i.url,
        )
      )
        result.push({ title, url: i.url, credit })
    } else if (
      /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(i.descriptionurl) &&
      /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\//.test(i.thumburl) &&
      /^image\/(jpeg|png|webp)$/.test(i.mime)
    )
      result.push({
        title:
          !related(topic, title) && bare(m?.ImageDescription?.value) ? bare(m.ImageDescription.value) : title,
        url: i.descriptionurl,
        credit,
        preview: i.thumburl,
        licence: bare(m?.LicenseShortName?.value) || 'Check rights',
        licenceURL: bare(m?.LicenseUrl?.value),
      })
  }
  return result
}
// Article search gives a second path to files whose Commons names are camera IDs.
// Only query Wikimedia. Resolve files through Commons again for attribution and a safe thumbnail.
export async function articlePhotos(topic: string, signal: AbortSignal) {
  if (!publicTerms(topic)) return []
  const get = async (host: string, params: Record<string, string>) => {
    const res = await fetch(
      'https://' +
        host +
        '/w/api.php?' +
        new URLSearchParams({ origin: '*', action: 'query', format: 'json', ...params }),
      { signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' },
    )
    if (!res.ok) return []
    return Object.values((await res.json())?.query?.pages || {}).slice(0, 4) as {
      title?: string
      pageimage?: string
    }[]
  }
  const locale = /[一-鿿]/.test(topic) ? 'zh' : /[ăâđêôơưạ-ỹ]/i.test(topic) ? 'vi' : 'en'
  const pages = await get(locale + '.wikipedia.org', {
    generator: 'search',
    gsrsearch: topic,
    gsrlimit: '4',
    gsrnamespace: '0',
    prop: 'pageimages',
    piprop: 'name',
    pilicense: 'free',
  })
  const names = pages.flatMap((p) =>
    p.pageimage &&
    /^[^|#<>\/]{1,160}\.(?:jpe?g|png|webp)$/i.test(p.pageimage) &&
    related(topic, p.title || '')
      ? ['File:' + p.pageimage]
      : [],
  )
  if (!names.length) return []
  const files = await get('commons.wikimedia.org', {
    titles: names.join('|'),
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: '960',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ImageDescription',
  })
  return commonsResults({ query: { pages: files } }, topic)
}
async function commons(topic: string, signal: AbortSignal, pdf = false) {
  const query = new URLSearchParams({
    action: 'query',
    origin: '*',
    format: 'json',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '8',
    gsrsearch: topic + ' filetype:' + (pdf ? 'pdf' : 'bitmap'),
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|ImageDescription',
    ...(!pdf ? { iiurlwidth: '960' } : {}),
  })
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + query, {
    signal,
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
  })
  return r.ok ? commonsResults(await r.json(), topic, pdf) : []
}
export async function probe(link: WebLink, signal: AbortSignal): Promise<MediaLead | undefined> {
  const r = resource(link)
  if (signal.aborted || !r) return
  if (r.format === 'PDF') {
    if (!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(r.url))
      return { ...link, state: 'PDF link' }
    const res = await fetch(r.url, {
      headers: { Range: 'bytes=0-511' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal,
    })
    const reader = res.body?.getReader()
    if (!reader) return
    try {
      if (res.ok && new TextDecoder().decode((await reader.read()).value?.slice(0, 512)).includes('%PDF-'))
        return { ...link, state: 'PDF header checked' }
    } finally {
      await reader.cancel()
    }
    return
  }
  if (
    !r.preview ||
    !/^https:\/\/(upload\.wikimedia\.org|commons\.wikimedia\.org|i\.ytimg\.com|api\.openverse\.org)\//.test(
      r.preview,
    )
  )
    return
  const src = r.preview
  return new Promise((resolve) => {
    const img = new Image()
    const finish = (ok = false) => {
      signal.removeEventListener('abort', cancel)
      img.onload = img.onerror = null
      const width = img.naturalWidth,
        height = img.naturalHeight
      img.removeAttribute('src')
      resolve(
        ok ? { ...link, width, height, state: r.video ? 'Thumbnail loaded' : 'Photo loaded' } : undefined,
      )
    }
    const cancel = () => finish()
    img.referrerPolicy = 'no-referrer'
    img.onload = () => finish(img.naturalWidth >= 240 && img.naturalHeight >= 120)
    img.onerror = cancel
    signal.addEventListener('abort', cancel, { once: true })
    img.src = src
  })
}
type Search = (input: ResearchInput, signal: AbortSignal) => Promise<ResearchAnswer>
export async function scout(
  turn: Exchange,
  terms: string,
  targets: Target[],
  ask: Search,
  signal: AbortSignal,
  check = probe,
  ranked = false,
) {
  const assets: MediaLead[] = [],
    issues: string[] = []
  const topic = terms.trim()
  if (!targets.length || !publicTerms(topic)) return { assets, issues }
  const cited = (turn.links || []).filter((_, i) => turn.answer.includes('[W' + (i + 1) + ']'))
  const results = await Promise.all(
    targets.map(async (format) => {
      const cap = format === 'Image' ? (ranked ? 8 : 2) : ranked ? 3 : 1
      const hits: MediaLead[] = []
      const seen = new Set<string>()
      async function collect(links: WebLink[]) {
        const candidates = links
          .filter((l) => {
            const k = recordKey(l)
            if (resource(l)?.format !== format || seen.has(k)) return false
            seen.add(k)
            return true
          })
          .slice(0, ranked ? 8 : 4)
        const found = await Promise.all(
          candidates.map((l) =>
            check(l, AbortSignal.any([signal, AbortSignal.timeout(4600)])).catch(() => undefined),
          ),
        )
        signal.throwIfAborted()
        for (const hit of found) if (hit && hits.length < cap) hits.push(hit)
      }
      const timed = () => AbortSignal.any([signal, AbortSignal.timeout(6800)])
      await collect(cited)
      if (hits.length < cap && format === 'Image') {
        const lists = await Promise.all([
          commons(topic, timed()).catch(() => []),
          findPhotos(topic, timed()).catch(() => []),
        ])
        signal.throwIfAborted()
        // Interleave providers so a long list from one cannot crowd out the other.
        const mixed = Array.from({ length: 12 }, (_, i) => lists.flatMap((a) => a.slice(i, i + 1))).flat()
        await collect(mixed.filter((l) => related(topic, l.title)))
        if (ranked && !hits.length && words(topic).length <= 4) {
          await collect(await articlePhotos(topic, timed()).catch(() => []))
        }
      }
      if (
        (!hits.length || (ranked && format === 'PDF' && hits.every((h) => h.state === 'PDF link'))) &&
        format !== 'Image'
      ) {
        try {
          const result = await ask(
            {
              prompt:
                goals[format] +
                ' Search only for this public topic: ' +
                topic +
                '. Return at most three matching sources with a short title and inline native web citation each. Skip uncertain matches. No other text.',
              context: '',
              history: [],
              research: { web: true, board: false, visuals: [] },
            },
            AbortSignal.any([signal, AbortSignal.timeout(30000)]),
          )
          await collect(
            result.links.filter(
              (l, i) =>
                result.answer.includes('[W' + (i + 1) + ']') &&
                related(
                  topic,
                  l.title + ' ' + result.answer.split('\n').find((s) => s.includes('[W' + (i + 1) + ']')),
                ),
            ),
          )
        } catch (e) {
          signal.throwIfAborted()
          if (e instanceof Error && /connection changed|Remove the API key/i.test(e.message)) throw e
        }
        if (format === 'PDF' && !hits.some((h) => h.state === 'PDF header checked') && hits.length < cap)
          await collect(await commons(topic, timed(), true).catch(() => []))
      }
      signal.throwIfAborted()
      return { format, hits }
    }),
  )
  for (const { format, hits } of results) {
    assets.push(...hits)
    if (!hits.length)
      issues.push(format + ' · No usable match returned. Scout manually or try other public keywords.')
  }
  return { assets, issues }
}
