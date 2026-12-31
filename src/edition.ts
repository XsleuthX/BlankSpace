import { sections } from './researchBoard'
import { recordKey, resource } from './researchSources'
import { spoken, type Finding } from './editorial'
import type { Exchange } from './conversation'
import type { WebLink } from './personal.mjs'
import type { Pace } from './production'

const unique = (items: WebLink[]) => [
  ...new Map(items.filter((l) => l && recordKey(l)).map((l) => [recordKey(l), l])).values(),
]
const compact = (l: WebLink) => ({ title: l.title.slice(0, 140), url: l.url })
const plain = (s: string) =>
  s
    .replace(/\[W\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const words = (s: string) => {
  const out = new Set<string>()
  for (const m of s.toLowerCase().match(/[\p{Script=Han}]+|[\p{L}]{3,}/gu) || []) {
    if (/[\p{Script=Han}]/u.test(m)) {
      for (let i = 0; i < m.length - 1; i++) out.add(m.slice(i, i + 2))
      continue
    }
    if (
      !/^(the|that|how|your|you|our|was|why|what|and|are|this|video|photo|file|from|with|over|for|its|their|there|they|when|who|where|more|have|after|before|than|new|part|can|about|had|has|now|singapore|report|reports|news|images?|youtube|commons|scene|footage|archive|source|evidence|original|illustration|expert|picture|into|actual|were|one|two|three|first|second|also|will|not|how|only|all|last|has|jpg|pdf)$/.test(
        m,
      )
    )
      out.add(m.replace(/([a-z]{4,})s$/, '$1'))
  }
  return out
}
export function scenesFor(answer: string) {
  const rows = sections(answer).rows.filter((r) => r.time)
  return [...new Set(rows.map((r) => r.chapter))].map((chapter) => {
    const group = rows.filter((r) => r.chapter === chapter),
      first = group[0]
    const body = group
      .filter((r) => !/picture|visual|画面|镜头/i.test(r.sub))
      .map((r) => plain(r.body))
      .join(' ')
    return {
      chapter,
      title: first.title,
      time: first.time!,
      body,
      full: group.map((r) => r.body).join('\n'),
    }
  })
}
export function bestScene(l: WebLink, sceneList: ReturnType<typeof scenesFor>, description = '') {
  const title = words(l.title),
    hint = words(description)
  const ranking = sceneList
    .map((s) => {
      const terms = words(s.title + ' ' + s.body)
      let score = 0
      for (const t of terms) score += title.has(t) ? 3 : hint.has(t) ? 1 : 0
      return { chapter: s.chapter, score }
    })
    .sort((a, b) => b.score - a.score)
  return ranking[0]?.score >= 3 ? ranking[0].chapter : undefined
}
export function makeEdition(
  prior: Exchange | undefined,
  answer: string,
  links: WebLink[],
  used: WebLink[],
  findings: Finding[],
  pacing: Record<number, Pace>,
  issues: string[],
  fresh: Set<string>,
) {
  const before = scenesFor(prior?.answer || ''),
    now = scenesFor(answer)
  const oldIds = new Set([...(prior?.answer.matchAll(/\[W(\d+)\]/g) || [])].map((m) => Number(m[1])))
  for (const f of Object.values(prior?.agent?.frames || {})) for (const n of f.refs) oldIds.add(n)
  const old = unique((prior?.links || []).filter((l, i) => oldIds.has(i + 1)))
  const oldKeys = new Set(old.map(recordKey)),
    kept = new Set(used.map(recordKey))
  const removed = old.filter((l) => !kept.has(recordKey(l))).map(compact)
  const added = unique(used)
    .filter((l) => !oldKeys.has(recordKey(l)))
    .map(compact)
  const unused = unique(links)
    .filter(
      (l) =>
        !kept.has(recordKey(l)) &&
        fresh.has(recordKey(l)) &&
        ['Image', 'PDF', 'YouTube'].includes(resource(l)?.format || ''),
    )
    .map(compact)
  const media = unique(used)
    .filter((l) => ['Image', 'YouTube', 'PDF'].includes(resource(l)?.format || ''))
    .map((l) => {
      const key = recordKey(l)
      const matches = now
        .filter((s) =>
          [...s.full.matchAll(/\[W(\d+)\]/g)].some(
            (m) => links[Number(m[1]) - 1] && recordKey(links[Number(m[1]) - 1]) === key,
          ),
        )
        .map((s) => s.chapter)
      return {
        ...compact(l),
        format: resource(l)!.format,
        seen: fresh.has(key),
        chapters: matches,
        topic: bestScene(l, now),
      }
    })
  const scenes = now.map((s, i) => {
    const prev = before.find((p) => p.time === s.time) || before[i]
    const list = findings.filter((q) => q.chapter === s.chapter)
    return {
      chapter: s.chapter,
      time: s.time,
      title: s.title,
      previous: prev?.title,
      change: !prev
        ? 'Added'
        : prev.time === s.time && prev.title === s.title && plain(prev.full) === plain(s.full)
          ? 'Kept'
          : 'Revised',
      pending: list.filter((q) => q.status !== 'Match' && q.status !== 'Cue').length,
      over: pacing[s.chapter]?.over || 0,
    }
  })
  const failure = issues.filter((s) =>
    /incomplete|missing|unavailable|budget|quota|time|duration|after zero|timing gaps|No timed|unusable|no cited|stopped|shortened/i.test(
      s,
    ),
  )
  const conflict = findings.filter((q) => q.status === 'Conflict').length
  const open = findings.filter((q) => q.status !== 'Match' && q.status !== 'Cue')
  const voice = open.filter((q) => spoken.test(q.role || '')).length
  const pages = open.filter((q) => q.pageIssue).length
  const local = findings.filter((q) => q.local).length
  const state = conflict
    ? 'Recording hold'
    : !findings.length || failure.length || !scenes.length
      ? 'Checks incomplete'
      : voice || open.length || scenes.some((s) => s.over)
        ? 'Review needed'
        : 'Ready for read-through'
  return {
    state,
    voice,
    pages,
    local,
    routes: ['Interview', 'Production', 'Fiction'].map((route) => ({
      route,
      count: findings.filter((q) => q.route === route).length,
    })),
    conflict,
    open: open.length,
    scenes,
    removed,
    added,
    unused,
    media,
    failure,
    previousCount: before.length,
    omitted: before.filter((p) => !now.some((s) => s.title === p.title)).map((p) => p.title),
  }
}
export type Edition = ReturnType<typeof makeEdition>
