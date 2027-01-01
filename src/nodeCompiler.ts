import { clean, list, obj } from './design'
import { parseGrid } from './creative'

type Spec = Record<string, unknown>
export function schedule(body: string) {
  const events: Spec[] = []
  const markers = [
    ...body.matchAll(
      /(?:^|[;；\n]|\s[-•]\s)\s*(?:[-*•]\s*)?\**((?:[01]?\d|2[0-3]):[0-5]\d|\d{4}-\d\d-\d\d)(?:\s*[-–—~至]\s*((?:[01]?\d|2[0-3]):[0-5]\d))?\**\s*[:：—–-]?\s+/g,
    ),
  ]
  markers.forEach((m, i) => {
    const text = body
      .slice(m.index! + m[0].length, markers[i + 1]?.index ?? body.length)
      .trim()
      .replace(/\*\*/g, '')
    if (text)
      events.push({
        when: m[1],
        title: text.slice(0, 90),
        detail: [m[2] ? 'Until ' + m[2] : '', text.length > 90 ? text : ''].filter(Boolean).join(' · '),
      })
  })
  return events
}
function number(v: unknown) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  const s = clean(v, 64).replace(/^(?:SGD|VND|USD|EUR|JPY|MYR|S\$|[$€£¥])\s*|\s*(?:VND|SGD|USD|đ|₫)$/gi, '')
  if (/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s)) {
    const n = Number(s.replaceAll(',', ''))
    if (Math.abs(n) <= Number.MAX_SAFE_INTEGER) return n
  }
}
function tableRows(body: string): unknown[] {
  try {
    const rows = parseGrid(body)
    if (rows[0].length === 2) return number(rows[0][1]) === undefined ? rows.slice(1) : rows
  } catch {}
  return body
    .split(/[;；\n]/)
    .map((line) => {
      const cells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .replace(/\*\*/g, '')
        .replace(/^[-•]\s+/, '')
        .split(/\s*(?:\||[:：=]| [–—-] )\s*/)
      return cells.length === 2 ? cells : []
    })
    .filter(([k, v]) => k && number(v) != null)
}
export function budgetRows(rows: [string, number][], flag: (s: string) => void) {
  const sub = /^(?:sub[ -]?total\b|小计|小計)/i,
    total =
      /^(?:(?:grand |estimated )?total(?: estimate| cost| budget| spend)?(?:\s*\(.*\))?|合计|總計|总计)$/i
  const rest = /^(?:unallocated|remaining|unused|未分配|余额)/i
  const items = rows.filter(([k]) => !sub.test(k) && !total.test(k))
  const sum = (a: [string, number][]) => a.reduce((s, r) => s + r[1], 0)
  if (rows.some(([k]) => sub.test(k)) && !items.length) flag('Budget needs individual items')
  const amount = sum(items),
    spent = sum(items.filter(([k]) => !rest.test(k)))
  for (const [key, n] of rows)
    if (total.test(key) && Math.min(Math.abs(n - amount), Math.abs(n - spent)) > 0.01)
      flag('Reported total does not match the line items')
  if (new Set(items.map(([k]) => k.trim().toLowerCase())).size !== items.length)
    flag('Check duplicate budget lines')
  if (items.some(([, v]) => v < 0)) flag('Confirm negative budget amounts')
  return items
}
export function runtime(brief: string) {
  const matches = [...brief.matchAll(/(\d+(?:\.\d+)?)[ -]?(seconds?|minutes?|mins?|secs?|分钟|秒|s\b)/gi)]
  const m =
    matches.find((x) =>
      /^(?:\s*(?:long|travel|short|explainer|promo|training|documentary|animated|product|brand|social)){0,3}\s*(?:film|video|spot|reel|trailer|animation|podcast|commercial|short|documentary|explainer|纪录片|视频|短片)/i.test(
        brief.slice(x.index! + x[0].length),
      ),
    ) || (matches.length === 1 ? matches[0] : undefined)
  return m ? { seconds: Math.round(+m[1] * (/^(m|分钟)/i.test(m[2]) ? 60 : 1)), text: m[0] } : undefined
}
export function normalizeNodes(
  input: unknown[],
  assignment: string,
  flag: (s: string) => void,
  note: (s: string) => void,
) {
  const nodes = input.map((x) => ({ ...obj(x) }))
  for (const n of nodes) {
    const body = clean(n.body, 1450),
      name = clean(n.title) || clean(n.id)
    if (
      ['timeline', 'data', 'scene'].includes(String(n.type)) &&
      typeof n.body === 'string' &&
      n.body.length > 1450
    )
      flag(name + ' · Check long input for omitted details')
    if (
      n.type === 'note' &&
      /schedule|day \d+|timeline|agenda|itinerary|行程|日程/i.test(name) &&
      schedule(body).length >= 2
    )
      n.type = 'timeline'
    if (n.type === 'timeline') {
      let events = list(n.events).map((e) => (typeof e === 'string' ? schedule(e)[0] || {} : obj(e)))
      if (!events.length && body) {
        events = schedule(body)
        if (events.length) note(name + ' · Converted ' + events.length + ' times into events')
      }
      if (events.length > 26) flag(name + ' · Split this timeline into shorter sections')
      n.events = events.map((e) => {
        const title = clean(e.title || e.label || e.event)
        const matches = nodes.filter(
          (x) =>
            x.type === 'scene' && title.length >= 4 && clean(x.title).toLowerCase() === title.toLowerCase(),
        )
        return {
          ...e,
          when: e.when || e.time || e.date,
          title,
          target: e.target || (!list(e.targets).length && matches.length === 1 ? matches[0].id : undefined),
        }
      })
    }
    if (n.type === 'note' && /budget|cost breakdown|预算|預算/i.test(name) && tableRows(body).length >= 2)
      n.type = 'data'
    if (n.type === 'data' || (n.type === 'chart' && !n.target)) {
      const raw = list(n.rows).length ? list(n.rows) : tableRows(body)
      let rows: [string, number][] = []
      for (const r of raw) {
        const [k, v] = Array.isArray(r) ? r : [obj(r).label ?? obj(r).item, obj(r).value ?? obj(r).amount]
        const num = number(v)
        if (!clean(k) || num == null) {
          flag(name + ' · Check numeric data rows')
          continue
        }
        rows.push([clean(k, 85), num])
      }
      if (rows.length && !list(n.rows).length) note(name + ' · Converted text into editable rows')
      if (
        /budget|cost|spend|预算|預算/i.test(name) ||
        (/budget|including reserve|预算/i.test(assignment) &&
          nodes.filter((x) => x.type === 'data').length === 1 &&
          n.type === 'data')
      ) {
        n.budget = true
        const items = budgetRows(rows, (s) => flag(name + ' · ' + s))
        if (items.length < rows.length) note(name + ' · Excluded summary rows from calculations')
        rows = items
      } else n.budget = false
      if (n.type === 'chart' && rows.length && nodes.length < 72) {
        let id = 'chart_data'
        while (nodes.some((x) => x.id === id)) id += '_'
        nodes.push({
          id,
          type: 'data',
          title: name + ' · Data',
          section: n.section,
          rows,
          unit: n.unit,
          refs: n.refs,
        })
        n.target = id
      } else n.rows = rows
    }
    if (n.type === 'scene') {
      let shots = list(n.shots)
        .map((x) =>
          clean(typeof x === 'string' ? x : obj(x).description || obj(x).direction || obj(x).title, 250),
        )
        .filter(Boolean)
      const raw =
        clean(n.shots, 1450) || body.match(/(?:^|\n)(?:shots?|shot list|镜头|鏡頭)\s*[:：]\s*([\s\S]+)/i)?.[1]
      if (!shots.length && raw) {
        shots = raw
          .split(/[;；\n]|\s+\d+[.)]\s+/)
          .map((x) => x.replace(/^\s*(?:[-•]|\d+[.)])\s*/, '').trim())
          .filter(Boolean)
        if (!clean(n.shots, 1450))
          n.body = body
            .slice(0, body.length - raw.length)
            .replace(/(?:shots?|shot list|镜头|鏡頭)\s*[:：]\s*$/i, '')
            .trim()
      }
      if (shots.length > 8) flag(name + ' · Split this scene into shorter shot lists')
      n.shots = shots
      n.seconds = number(n.seconds ?? n.duration)
    }
  }
  return nodes
}

// Only retime proposed edits, never recorded clips or existing user projects.
export function paceDraft(p: Spec, brief: string) {
  const target = runtime(brief)?.seconds
  const scenes = list(p.nodes)
    .map(obj)
    .filter((x) => x.type === 'scene')
  if (
    !target ||
    !scenes.length ||
    target > 86400 ||
    scenes.some((n) => n.locked || n.fixed || n.start != null || n.end != null) ||
    /do not retime|fixed durations?|locked timings?/i.test(brief)
  )
    return
  const durations = scenes.map((n) => number(n.seconds ?? n.duration) || 0)
  const sum = durations.reduce((a, b) => a + b, 0)
  if (
    sum === target ||
    !sum ||
    Math.abs(sum - target) > target * 0.2 ||
    durations.some((n) => !Number.isInteger(n) || n <= 0)
  )
    return
  let prev = 0,
    total = 0
  const updated = durations.map((n) => {
    total += n
    const end = Math.round((total * target) / sum)
    const span = end - prev
    prev = end
    return span
  })
  if (updated.some((v, i) => v < Math.max(1, list(scenes[i].shots).length))) return
  scenes.forEach((n, i) => {
    n.seconds = updated[i]
  })
  return 'Adjusted proposed scene timing from ' + sum + 's to ' + target + 's. Review pacing.'
}
