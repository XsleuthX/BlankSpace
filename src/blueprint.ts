import { riskyLine } from './evidence'
import { normalizeNodes, runtime } from './nodeCompiler'
import { card, fresh, uid, kinds, type Kind, type Card } from './model'
import { type Exchange } from './conversation'
import { sourceCard, resource, recordKey } from './researchSources'
import { arrange, choice, clean, coord, list, obj, tint } from './design'
import { formats, hex, toCSV } from './creative'
import { position } from './timeline'

export const isBlueprint = (p: Record<string, unknown>) => Array.isArray(p.sections) && Array.isArray(p.nodes)
const cleanId = (x: unknown) => (typeof x === 'string' && /^[\w-]{1,48}$/.test(x) ? x : '')
const time = (t: number) => [Math.floor(t / 60), t % 60].map((x) => String(x).padStart(2, '0')).join(':')
export function compile(turn: Exchange, p: Record<string, unknown>) {
  const b = fresh(clean(p.title) || 'Untitled design')
  const defects = new Set<string>(),
    issues: string[] = []
  const flag = (s: string) => {
    defects.add(s)
  }
  const design = obj(p.design),
    layout = choice(design.layout),
    inks = list(design.palette).filter(hex).slice(0, 8)
  if (!inks.length) inks.push('#26786B', '#5667AC', '#925770', '#B07433')
  const groups = new Map<string, Card>(),
    ids = new Map<string, Card>(),
    sources = new Map<string, Card>()
  const assignment = [turn.question, turn.originalQuestion].filter(Boolean).join(' ')
  if (list(p.nodes).length > 72 || list(p.sections).length > 16 || list(p.connections).length > 120)
    throw Error('Blueprint too large')
  const nodeSpecs = normalizeNodes(list(p.nodes), assignment, flag, (s) => issues.push(s))
  for (const [i, s] of list(p.sections).map(obj).entries()) {
    const key = cleanId(s.id)
    if (!key || groups.has(key)) throw Error('Section IDs must be unique')
    const ink = hex(s.color) ? s.color : inks[i % inks.length]
    const g = card({
      kind: 'group',
      title: clean(s.title, 90) || key,
      color: ink,
      meta: {
        frame: true,
        researchTopic: true,
        accent: ink,
        designId: key,
        sectionLayout: choice(s.layout),
        boardLayout: layout,
        gx: coord(s.x),
        gy: coord(s.y),
        concept: clean(design.concept, 360),
      },
    })
    b.cards.push(g)
    groups.set(key, g)
  }
  if (!groups.size) throw Error('Missing sections')
  const wire = (a: Card | undefined, d: Card | undefined, label: string) => {
    if (!a || !d || a === d) {
      flag('Repair an invalid connection · ' + label)
      return
    }
    if (!b.edges.some((e) => e.from === a.id && e.to === d.id))
      b.edges.push({ id: uid(), from: a.id, to: d.id, label })
  }
  const lookup = (label: string) => {
    const n = Number(label.match(/^\[?W(\d+)\]?$/)?.[1])
    const l = turn.links?.[n - 1]
    return l && turn.answer.includes('[W' + n + ']') && resource(l) ? l : undefined
  }
  const pending: (() => void)[] = []
  let elapsed = 0,
    scenes = 0
  const total = nodeSpecs.filter((n) => n.type === 'scene').length
  const seenAssets = new Set<string>()
  function add(g: Card, c: Card, n: Record<string, unknown> = {}) {
    const k = c.kind,
      hero = n.size === 'hero',
      small = n.size === 'small'
    const w =
      k === 'timeline'
        ? Math.max(720, Math.min(1700, list(c.meta?.events).length * 116))
        : hero
          ? 590
          : ['data', 'scene', 'chart', 'palette'].includes(k)
            ? 460
            : small
              ? 264
              : 352
    const h =
      k === 'timeline'
        ? 308
        : k === 'scene'
          ? 336
          : k === 'data'
            ? Math.max(265, 140 + c.body.split('\n').length * 34)
            : k === 'chart'
              ? 322
              : k === 'palette'
                ? 210
                : ['image', 'pdf', 'video'].includes(k)
                  ? Math.round(w * 0.63 + 74)
                  : Math.max(
                      164,
                      112 + Math.ceil(c.body.length / (w / 9 - 6)) * 26 + c.body.split('\n').length * 18,
                    )
    c.w = w
    c.h = Math.min(950, h)
    c.groupId = g.id
    c.meta = {
      ...c.meta,
      designId: cleanId(n.id),
      gx: coord(n.x),
      gy: coord(n.y),
      role: clean(n.role, 60),
    }
    if (!c.color && !['video', 'pdf', 'image'].includes(k))
      c.color = tint(hex(n.color) ? n.color : g.color!, hero ? 0.79 : 0.93)
    b.cards.push(c)
    return c
  }
  function cite(g: Card, label: string, spec?: Record<string, unknown>) {
    const l = lookup(label)
    if (!l) {
      flag('Unknown source ' + label)
      return
    }
    const key = recordKey(l)
    if (sources.has(key)) {
      const prior = sources.get(key)!
      if (!prior.meta?.reference) {
        const ref = '[W' + label.replace(/\D/g, '') + ']'
        prior.meta = { ...prior.meta, reference: ref }
        prior.title = ref + ' ' + prior.title
      }
      return prior
    }
    const c = add(g, sourceCard(l, '[W' + label.replace(/\D/g, '') + ']', turn.date), spec)
    sources.set(key, c)
    return c
  }
  for (const n of nodeSpecs) {
    const id = cleanId(n.id),
      kind = kinds.find((k) => k === n.type)
    if (!id || ids.has(id) || !kind || kind === 'group' || kind === 'shot')
      throw Error('Unknown or duplicate node')
    const g = groups.get(cleanId(n.section))
    if (!g) throw Error('Missing parent section')
    const title = clean(n.title, 110) || id
    const body = clean(n.body, 1450).replace(/\[W\d+\]/g, (v) => (lookup(v) ? v : '[check source]'))
    const refs = [
      ...new Set([
        ...list(n.refs).map((v) => clean(v, 10).replace(/[\[\]]/g, '')),
        ...Array.from(body.matchAll(/\[(W\d+)\]/g), (m) => m[1]),
      ]),
    ].slice(0, 6)
    if (kind === 'source') {
      const s = cite(g, refs[0] || '', n)
      if (s) {
        ids.set(id, s)
        continue
      }
    }
    let c = card({ kind, title, body, meta: {} })
    const target = () => ids.get(cleanId(n.target))
    if (['image', 'pdf', 'video', 'audio'].includes(kind)) {
      const hit = turn.assets?.find(
        (l) =>
          l.node === id &&
          resource(l)?.format ===
            ({ image: 'Image', pdf: 'PDF', video: 'YouTube' } as Record<string, string>)[kind] &&
          !seenAssets.has(recordKey(l)),
      )
      if (hit && !sources.has(recordKey(hit))) {
        c = sourceCard(hit, '', turn.date)
        if (hit.contextual) {
          c.title = 'Reference only · ' + c.title
          c.meta = { ...c.meta, contextual: true }
        }
        c.meta = { ...c.meta, assetState: hit.state, brief: body, designTitle: title }
        seenAssets.add(recordKey(hit))
        sources.set(recordKey(hit), c)
      } else if (hit) {
        const existing = sources.get(recordKey(hit))!
        existing.meta = { ...existing.meta, assetState: hit.state }
        ids.set(id, existing)
        continue
      } else {
        c.meta = { plannedAsset: true, searchBrief: clean(n.query, 100) }
        c.title = 'To source · ' + title
      }
    }
    const m = c.meta!
    if (['image', 'video', 'pdf'].includes(kind) && n.target)
      pending.push(() => {
        const a = target()
        if (
          a &&
          !b.edges.some((e) => (e.from === a.id && e.to === c.id) || (e.from === c.id && e.to === a.id)) &&
          !list(p.connections)
            .map(obj)
            .some((e) => (e.from === id && e.to === n.target) || (e.to === id && e.from === n.target))
        )
          wire(c, a, 'Visual reference')
      })
    if (kind === 'source') {
      c.kind = 'reference'
      m.rights = 'Unverified'
    }
    if (kind === 'claim' && !refs.some(lookup)) {
      flag(title + ' · Claim needs evidence')
      m.claimStatus = 'Unverified'
    }
    if (
      kind === 'note' &&
      !refs.some(lookup) &&
      /\b(?:reported|confirmed|according to|published|surveyed|recorded|percent|statistics)\b|\d+%/i.test(
        body,
      ) &&
      !/^(?:propos|estimate|plan|if |draft|assume|scout)/i.test(title + ' ' + body)
    )
      flag(title + ' · Check factual note against a source')
    if (['scene', 'story', 'claim', 'quote'].includes(kind) && riskyLine(title + ' ' + body, turn)) {
      m.claimStatus = 'Unverified'
      flag(title + ' · Review disputed or uncertain evidence before using this line')
    }
    if (kind === 'quote') {
      c.speaker = 'Proposed line · verify'
      if (!refs.length) m.draft = true
    }
    if (kind === 'task') {
      const items = list(n.items)
        .map((v) => clean(v, 130))
        .filter(Boolean)
        .slice(0, 10)
      c.body = (items.length ? items : [body || title]).map((v) => '[ ] ' + v).join('\n')
    }
    if (kind === 'palette') {
      m.palette = true
      const colors = list(n.colors).filter(hex)
      c.body = (colors.length ? colors : inks).slice(0, 10).join('\n')
    }
    if (kind === 'data') {
      const rows = list(n.rows)
        .map(list)
        .slice(0, 32)
        .filter(([k, v]) => clean(k) && typeof v === 'number' && Number.isFinite(v))
        .map(([k, v]) => [clean(k, 85).replace(/^[=+@-]/, "'" + String(k)[0]), String(v)])
      if (!rows.length || rows.length !== list(n.rows).length) flag(title + ' · Check numeric data rows')
      c.body = toCSV([[clean(n.label, 50) || 'Item', clean(n.unit, 35) || 'Value'], ...rows])
      const cap = assignment.match(/\b(VND|SGD|USD|EUR|MYR|JPY|GBP|AUD|CAD|CNY|INR)\s*([\d,]+(?:\.\d+)?)/i)
      if (cap && n.budget) {
        const sum = rows.reduce((s, r) => s + Number(r[1]), 0)
        if (Math.abs(sum - Number(cap[2].replaceAll(',', ''))) > 0.01)
          flag(title + ' · ' + sum + ' allocated against ' + cap[0])
        if (
          /reserve/i.test(assignment) &&
          !rows.some(([r]) => /reserve|emergency|contingency|buffer|备用/i.test(r))
        )
          flag('Specify a reserve')
      }
    }
    if (kind === 'chart') {
      m.chartType = formats.find((v) => v === n.chartType) || 'Bar'
      pending.push(() => {
        if (target()?.kind === 'data') wire(target(), c, 'Data')
        else flag(title + ' · Connect a data table')
      })
    }
    if (kind === 'clip') {
      if (
        typeof n.start === 'number' &&
        typeof n.end === 'number' &&
        n.start >= 0 &&
        n.end > n.start &&
        n.end <= 86400
      ) {
        c.start = n.start
        c.end = n.end
      } else flag(title + ' · Invalid clip times')
      pending.push(() => {
        const t = target()
        if (t && ['video', 'audio'].includes(t.kind)) {
          wire(t, c, 'Extract')
          m.plannedAsset = !t.assetId
        } else {
          m.plannedAsset = true
          flag(title + ' · Missing clip source')
        }
      })
    }
    if (kind === 'timeline') {
      const events = list(n.events).map(obj).slice(0, 26)
      const mode = events.some((e) => clean(e.when).includes(':')) ? 'media' : 'history'
      let prev = -Infinity
      m.timelineMode = mode
      m.spacing = 'free'
      m.events = events.map((e, i) => {
        if (!clean(e.title)) flag(title + ' · Untitled event')
        let when = clean(e.when, 22)
        if (/^\d{1,2}:\d\d$/.test(when)) when += ':00'
        const t = position(when, mode)
        if (t === null || t < prev || (mode === 'media' && t >= 86400))
          flag(title + ' · Check event order and times')
        else prev = t
        if (mode === 'media' && t !== null) {
          const minutes = (v: unknown) =>
            /^([01]?\d|2[0-3]):[0-5]\d$/.test(clean(v)) ? position(clean(v) + ':00', 'media') : null
          const opens = minutes(e.opens),
            closes = minutes(e.closes)
          if (
            opens !== null &&
            closes !== null &&
            (opens < closes ? t < opens || t >= closes : t < opens && t >= closes)
          )
            flag(title + ' · ' + clean(e.title, 65) + ' is outside supplied opening hours')
        }
        const cardIds: string[] = []
        for (const targetId of new Set([e.target, ...list(e.targets)].filter(Boolean).slice(0, 10)))
          pending.push(() => {
            const a = ids.get(cleanId(targetId))
            if (a && a !== c) cardIds.push(a.id)
            else flag(title + ' · Unknown event target')
          })
        return {
          id: uid(),
          when,
          title: clean(e.title, 90),
          detail: clean(e.detail, 260),
          url: '',
          offset: events.length === 1 ? 0.5 : 0.05 + (i * 0.9) / (events.length - 1),
          color: inks[i % inks.length],
          lane: i % 2 ? 'below' : 'above',
          cardIds,
        }
      })
      if (/meals?|breakfast|lunch|dinner/i.test(assignment) && mode === 'media' && events.length >= 2) {
        const stops = events.map((e) => clean(e.title) + ' ' + clean(e.detail)).join(' ')
        const times = (m.events as { when: string }[])
          .map((e) => position(e.when, 'media'))
          .filter((x): x is number => x !== null)
        const meals: [string, number, RegExp][] = [
          ['breakfast', 8, /breakfast|brunch|早餐|早饭/i],
          ['lunch', 12.5, /lunch|brunch|午餐|午饭/i],
          ['dinner', 19, /dinner|supper|晚餐|晚饭/i],
        ]
        for (const [meal, hour, pattern] of meals) {
          if (Math.min(...times) <= hour * 3600 && Math.max(...times) >= hour * 3600 && !pattern.test(stops))
            flag(title + ' · Check ' + meal + ' slot')
        }
      }
      if (!events.length) flag(title + ' · Empty timeline')
    }
    if (kind === 'scene') {
      const sec =
        typeof n.seconds === 'number' && Number.isInteger(n.seconds) && n.seconds > 0 && n.seconds <= 86400
          ? n.seconds
          : 0
      if (!sec) flag(title + ' · Set duration')
      const shots = list(n.shots)
        .map((s) => clean(s, 250))
        .filter(Boolean)
        .slice(0, 8)
      c.start = elapsed
      elapsed += sec
      c.end = elapsed
      scenes++
      Object.assign(m, {
        duration: sec,
        researchScene: true,
        inlineScene: true,
        sequence: scenes,
        total,
        researchChapter: scenes,
        clock: time(c.start) + '–' + time(elapsed),
      })
      if (sec < shots.length) flag(title + ' · Shots need at least one second each')
      if (!shots.length) flag(title + ' · Add shot directions')
      shots.forEach((s, i) =>
        b.cards.push(
          card({
            kind: 'shot',
            parentId: c.id,
            groupId: g.id,
            title: s.slice(0, 64),
            body: s,
            w: 202,
            h: 165,
            meta: {
              shotIndex: i + 1,
              duration: Math.round((sec * (i + 1)) / shots.length) - Math.round((sec * i) / shots.length),
            },
          }),
        ),
      )
      if (body) {
        if (
          body
            .replace(/\[W\d+\]/g, '')
            .trim()
            .split(/\s+/).length >
          sec * 2.65
        )
          flag(title + ' · Narration runs long')
        const story = add(
          g,
          card({
            kind: 'story',
            title: m.clock + ' · Host draft',
            body,
            meta: { storyRole: 'Voiceover', researchChapter: scenes, researchDraft: true },
          }),
        )
        wire(c, story, 'Narration')
        c.body = title
      }
    }
    if (
      /(?:gave us permission|agreed to be filmed|told us|we asked permission|they said|we interviewed)/i.test(
        body,
      ) &&
      !/^(?:if |proposed|hypothetical|example|fictional)/i.test(body.trim())
    )
      flag(title + ' · Unverified encounter or consent. Remove before use.')
    add(g, c, n)
    ids.set(id, c)
    for (const ref of refs)
      pending.push(() => {
        const s = cite(g, ref)
        if (s && s !== c) wire(c, s, 'Source')
      })
  }
  for (const fn of pending) fn()
  for (const e of list(p.connections).map(obj))
    wire(ids.get(cleanId(e.from)), ids.get(cleanId(e.to)), clean(e.relationship, 44))
  for (const n of nodeSpecs.filter((n) => n.type === 'image')) {
    const image = ids.get(cleanId(n.id))
    if (!image?.url || image.meta?.contextual || image.meta?.assetState !== 'Photo loaded') continue
    for (const edge of b.edges) {
      if (edge.from !== image.id && edge.to !== image.id) continue
      const scene = b.cards.find(
        (c) => c.kind === 'scene' && c.id === (edge.from === image.id ? edge.to : edge.from),
      )
      if (!scene) continue
      const shots = b.cards.filter((c) => c.parentId === scene.id && c.kind === 'shot')
      const shot = shots[Number(n.shot) - 1] || shots.find((s) => !s.meta?.frameReference)
      if (shot && !shot.meta?.frameReference)
        shot.meta = {
          ...shot.meta,
          frameReference: image.url,
          referenceCredit: image.meta?.credit,
          referencePage: image.meta?.sourcePage,
        }
    }
  }
  b.cards = b.cards.filter((c) => c.kind !== 'group' || b.cards.some((a) => a.groupId === c.id))
  if (!ids.size || b.cards.length > 320) throw Error('Invalid board size')
  const duration = runtime(turn.question) || runtime(turn.originalQuestion || '')
  if (duration && (scenes || /film|video|纪录片|视频/i.test(assignment)) && elapsed !== duration.seconds)
    flag('Runtime ' + elapsed + 's differs from ' + duration.text)
  if (
    /\bbudget\b|including reserve/i.test(assignment) &&
    /\b(VND|SGD|USD|EUR|MYR|JPY)\b/i.test(assignment) &&
    !b.cards.some((c) => c.kind === 'data')
  )
    flag('Budget details cannot be checked. Supply a numeric breakdown.')
  if (/timed walking route|timed itinerary/i.test(assignment) && !b.cards.some((c) => c.kind === 'timeline'))
    flag('Check the requested schedule and day breaks.')
  if (scenes && b.cards.some((c) => c.kind === 'timeline')) {
    const linked = new Set(b.cards.flatMap((c) => list(c.meta?.events).flatMap((e) => list(obj(e).cardIds))))
    for (const s of b.cards.filter((c) => c.kind === 'scene'))
      if (!linked.has(s.id)) flag(s.title + ' · No direct schedule link')
  }
  if (/\ball (?:20 )?(?:editable )?(?:node|card) types/i.test(assignment))
    for (const k of kinds) if (!b.cards.some((c) => c.kind === k)) flag('Missing requested type ' + k)
  const empty = b.cards.filter((c) => c.meta?.plannedAsset).length
  if (empty) issues.push(empty + ' media cues still need files. Verify rights and playback.')
  if (!sources.size) issues.push('No publisher links on this board. Treat as a proposal.')
  // A dense source list must not determine the dimensions of the opening scene.
  const evidence = [...sources.values()].filter((c) => c.kind === 'source' && !c.meta?.designId)
  if (evidence.length >= 6 && b.cards.length < 320 && layout !== 'free') {
    const shelf = card({
      kind: 'group',
      title: /[一-鿿]/.test(assignment) ? '参考来源' : 'Sources',
      color: inks[0],
      meta: {
        frame: true,
        researchTopic: true,
        accent: inks[0],
        sectionLayout: 'gallery',
        boardLayout: layout,
        sourceShelf: true,
      },
    })
    b.cards.push(shelf)
    for (const c of evidence) {
      c.groupId = shelf.id
      c.w = 276
      c.h = 155
    }
    b.cards = b.cards.filter((c) => c.kind !== 'group' || b.cards.some((a) => a.groupId === c.id))
  }
  arrange(b, layout)
  return { board: b, issues: [...defects, ...issues], defects: [...defects], scenes }
}
