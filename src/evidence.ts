import type { WebLink } from './personal.mjs'
import { resource, recordKey } from './researchSources'
import type { Exchange } from './conversation'
import { clean } from './design'

export type Finding = { status: 'Supported' | 'Conflict' | 'Unresolved'; text: string; links: WebLink[] }
// Only the independent search can populate these. Never interpret an initial draft's
// own "verified" language as a check. Preserve URLs, even across reference renumbering.
export function findings(checked: string, links: WebLink[]): Finding[] {
  return checked
    .split(/\n+/)
    .filter((s) => s.trim())
    .slice(0, 6)
    .map((line) => {
      const refs = [...new Set([...line.matchAll(/\[W(\d+)\]/g)].map((m) => Number(m[1]) - 1))]
      const sources = refs
        .map((i) => links[i])
        .filter((l) => l && resource(l) && l.url.startsWith('https://'))
      const text = clean(
        line
          .replace(/\[W\d+\]/g, '')
          .replace(/^[#*\s-]+/, '')
          .replace(/\*\*/g, ''),
        460,
      )
      const status = /^CONFLICT\b/i.test(text)
        ? 'Conflict'
        : sources.length && /^SUPPORTED\b/i.test(text)
          ? 'Supported'
          : 'Unresolved'
      return {
        status,
        text: text.replace(/^(SUPPORTED|CONFLICT|UNRESOLVED)\s*[|:—-]?\s*/i, ''),
        links: sources,
      }
    })
}
export function evidenceContext(t: Exchange) {
  return t.checks?.map((c) => ({
    status: c.status,
    detail: c.text,
    refs: c.links.flatMap((l) => {
      const i = t.links?.findIndex((v) => recordKey(v) === recordKey(l)) ?? -1
      return i >= 0 && t.answer.includes('[W' + (i + 1) + ']') ? ['W' + (i + 1)] : []
    }),
  }))
}
export function riskyLine(body: string, t: Exchange) {
  const words = (s: string) => [
    ...new Set(s.toLowerCase().match(/[\p{L}0-9]{4,}|[\u4e00-\u9fff]{2,}/gu) || []),
  ]
  const topic = words(body)
  return t.checks?.some(
    (c) => c.status !== 'Supported' && words(c.text).filter((w) => topic.includes(w)).length >= 2,
  )
}
