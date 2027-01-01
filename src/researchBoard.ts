import { composeBoard } from './composition'
import { onePage, outlineLabels, descriptiveTitle } from './outline'
import { coverage, resource, sourceCard, recordKey } from './researchSources'
import { card, fresh, uid, web, type Card } from './model'
import type { Exchange } from './conversation'
import type { WebLink } from './personal.mjs'

// Only source URLs returned by the search API are converted into web-link cards.
export function annotate(s: string, links: WebLink[] = []) {
  return s.replace(/!?\[([^\]\n]*)\]\(https?:\/\/[^)\n]*\)/gi, '$1').replace(/\[W(\d+)\]/g, (label, n) => {
    const url = web(links[Number(n) - 1]?.url)
    return url ? label + '(' + url.replaceAll('(', '%28').replaceAll(')', '%29') + ')' : label
  })
}

type Chapter = {
  title: string
  body: string
  time?: string
  start?: number
  end?: number
  chapter: number
  sub: string
}
const marks = /\[([WSV])(\d+)\]/g
const timing = /(?:^|\s|\[|\()((?:\d{1,2}:)?\d{1,3}:\d{2})\s*[–—\-→~至]\s*((?:\d{1,2}:)?\d{1,3}:\d{2})/
const clean = (s: string) =>
  s
    .replace(/\*\*|__/g, '')
    .replace(/^[\s#·|:—–\-]+|[\s·|:—–\-]+$/g, '')
    .trim()
const unnumber = (s: string) =>
  clean(s).replace(/^(?:(?:scene|chapter|part)\s+)?\d{1,3}(?:\s*[.)、:：|·—–-]\s*|\s{2,})/i, '')
const seconds = (s: string) => s.split(':').reduce((n, v) => n * 60 + Number(v), 0)
const short = (s: string, n: number) =>
  Array.from(s).length > n
    ? Array.from(s)
        .slice(0, n - 1)
        .join('')
        .trimEnd() + '…'
    : s
const isQuestion = (s: string) =>
  /open questions?|reporting next|unknown|verify|待查|待核|问题|追问|疑问|待确认/i.test(s)
const plain = (s: string) =>
  s
    .replace(/!?\[([^\]]*)\]\(https?:\/\/[^)\s]*\)/gi, '$1')
    .replace(marks, '')
    .replace(/[*_#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

// A chapter owns its clock, including when a model puts it on a line before a subheading.
export function sections(answer: string) {
  const lines = answer.trim().split(/\r?\n/)
  const title = /^#\s+/.test(lines[0]) ? lines.shift()!.replace(/^#\s+/, '').trim() : ''
  const rows: Chapter[] = []
  let chapter = 0,
    head = '',
    sub = '',
    body: string[] = [],
    refs: string[] = title.match(marks) || []
  let clock: Partial<Chapter> = {}
  function flush() {
    const text = body.join('\n').trim()
    if (text) {
      rows.push({ title: head || 'Findings', body: [text, ...refs].join(' '), chapter, sub, ...clock })
      refs = []
    }
    body = []
  }
  function takeClock(line: string) {
    const m = timing.exec(line.replace(/\*\*/g, ''))
    if (!m) return line
    clock = { time: m[1] + '–' + m[2], start: seconds(m[1]), end: seconds(m[2]) }
    return clean(
      line
        .replace(/\*\*/g, '')
        .replace(m[0], ' ')
        .replace(/^\s*[\])]?[\s·|,()—–\-]*\d+\s*(?:seconds?|secs?|s\b|秒)\s*\)?/i, '')
        .replace(/^[\])]/, ''),
    )
  }
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim()
    if (/^(-{3,}|\*{3,})$/.test(line)) continue
    const h = /^(#{1,6})\s+(.+)$/.exec(line)
    if (h) {
      flush()
      refs.push(...(h[2].match(marks) || []))
      const label = h[2].replace(marks, '')
      if (h[1].length <= 2 || !head || timing.test(label)) {
        chapter++
        clock = {}
        head = unnumber(takeClock(label)) || 'Section ' + chapter
        sub = ''
      } else sub = clean(label)
      continue
    }
    if (!body.length && !clock.time && line.length < 100) line = takeClock(line)
    if (/^\|/.test(line) && /^\s*\|[\s:|\-]+\|\s*$/.test(lines[i + 1] || '')) {
      const headers = line
        .split('|')
        .slice(1, -1)
        .map((v) => v.trim())
      body.push('**' + headers.join(' · ') + '**')
      i++
      while (/^\s*\|/.test(lines[i + 1] || '')) {
        const cells = lines[++i]
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((s) => s.trim())
        body.push('• ' + cells.join('  ·  '))
      }
      continue
    }
    if (line || (body.length && body.at(-1))) body.push(line)
  }
  flush()
  if (!rows.length) rows.push({ title: head || 'Findings', body: answer.trim(), chapter, sub, ...clock })
  else if (refs.length) rows[rows.length - 1].body += ' ' + refs.join(' ')
  return { title, rows }
}

const refIds = (s: string) => Array.from(new Set(s.match(marks) || []))
// Estimate wrapped lines by visible text. Links keep their annotation tokens until layout is done.
function measure(s: string) {
  return s
    .split('\n')
    .reduce((n, l) => n + Math.max(1, Math.ceil(l.replace(/[^\x00-\xff]/g, 'xx').length / 45)), 0)
}
function fragments(row: Chapter) {
  const out: string[] = []
  let chunk = ''
  const add = (s: string) => {
    if (chunk && (measure(chunk + '\n' + s) > 12 || refIds(chunk + '\n' + s).length > 2)) {
      out.push(chunk.trim())
      chunk = ''
    }
    if (s || chunk) chunk += (chunk ? '\n' : '') + s
  }
  const lines = row.body.split('\n')
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    if (/^\*\*[^*]{1,95}\*\*$/.test(l)) {
      let next = i + 1
      while (next < lines.length && !lines[next].trim()) next++
      if (lines[next] && l.length + lines[next].length <= 410) {
        l += '\n' + lines[next]
        i = next
      }
    }
    while (l.length > 416) {
      const at = Math.max(
        l.lastIndexOf('. ', 399) + 1,
        l.lastIndexOf('。', 399) + 1,
        l.lastIndexOf(' ', 399),
      )
      let stop = at > 200 ? at : 400
      const bracket = l.lastIndexOf('[', stop - 1)
      if (bracket >= 0 && stop - bracket < 8) stop = bracket
      if (/[\uD800-\uDBFF]/.test(l[stop - 1])) stop--
      add(l.slice(0, stop))
      l = l.slice(stop).trimStart()
    }
    if (l.trim()) add(l)
  }
  if (chunk.trim()) out.push(chunk.trim())
  return out.map((body, i) => ({ ...row, body, part: i }))
}
const fills = ['#ffdfd6', '#dfebff', '#d5f6ea', '#ffefc8', '#e9e4fd', '#dbf1f5']
const strokes = ['#e37860', '#729ce2', '#46b185', '#dd9b37', '#9f84de', '#499db5']
const serial = (i: number) => String(i).padStart(2, '0')
type Piece = ReturnType<typeof fragments>[number]
const native = (turn: Exchange, label: string) =>
  turn.sources.find((s) => s.startsWith(label + ' ') && !s.endsWith(' Unmatched reference'))
function valid(turn: Exchange, label: string) {
  return label[1] === 'W' ? !!resourceFor(turn, label) : !!native(turn, label)
}
function resourceFor(turn: Exchange, label: string) {
  const link = turn.links?.[Number(label.slice(2, -1)) - 1]
  return link && resource(link)
}
function study(turn: Exchange) {
  const { title, rows } = sections(turn.answer)
  const name =
    (turn.revision ? 'R' + turn.revision + ' · ' : '') +
    short(plain(title) || turn.originalQuestion || turn.question || 'Research', 72)
  const chapters = rows.filter((r, i) => !i || rows[i - 1].chapter !== r.chapter)
  const timed = chapters.filter((r) => r.time)
  const outline = outlineLabels(turn.originalQuestion || turn.question)
  timed.forEach((scene, i) => {
    const label = descriptiveTitle(
      scene.title,
      scene.body,
      turn.agent?.frames?.[scene.chapter]?.caption,
      outline.length === timed.length ? outline[i] : undefined,
    )
    for (const row of rows) if (row.chapter === scene.chapter) row.title = label
  })
  const issues = [...(turn.issues || [])]
  if (timed.some((r, i) => r.end! <= r.start! || (i && timed[i - 1].end !== r.start)))
    issues.push('Check gaps, overlaps or invalid scene durations.')
  const refs = refIds(
    rows.map((r) => r.body).join('\n') +
      Object.values(turn.agent?.frames || {})
        .flatMap((f) => f.refs.map((n) => '[W' + n + ']'))
        .join(' '),
  )
  const unresolved = refs.filter((k) => !valid(turn, k))
  if (unresolved.length) issues.push('Unknown references ' + unresolved.join(' '))
  const links = (turn.links || []).filter((_, i) => refs.includes('[W' + (i + 1) + ']'))
  const pieces = rows.flatMap(fragments)
  const gaps = pieces.filter(
    (p) => !isQuestion(p.title) && !isQuestion(p.sub) && !refIds(p.body).some((k) => valid(turn, k)),
  )
  if (gaps.length) issues.push(gaps.length + ' notes have no direct citation.')
  if (pieces.length > 180) throw Error('Too many sections to preview. Refine this reply into fewer topics.')
  return { name, rows, chapters, timed, issues, links, pieces, gaps }
}
function link(b: ReturnType<typeof fresh>, a: Card, z: Card, horizontal = false) {
  b.edges.push({
    id: uid(),
    from: a.id,
    to: z.id,
    route: horizontal ? { start: 'right', end: 'left' } : { start: 'bottom', end: 'top' },
  })
}
function frame(label: string, index: number, topic: number) {
  return card({
    kind: 'group',
    title: label,
    color: strokes[index % 6],
    meta: { frame: true, researchTopic: topic, frameFill: fills[index % 6] },
  })
}
type Study = ReturnType<typeof study>
function detail(turn: Exchange, d: Study, part: Piece[], name: string, offset: number, rooted: boolean) {
  const b = fresh(name)
  const links = turn.links || []
  const root = card({
    title: d.name,
    body: turn.question,
    w: 456,
    h: Math.max(356, 170 + measure(turn.question) * 26),
    color: '#eee9ff',
    tags: ['Research brief'],
    meta: {
      researchRoot: true,
      ...(turn.agent
        ? {
            researchRun: {
              requests: turn.agent.requests,
              revision: turn.revision || 1,
              request: turn.question,
              original: turn.originalQuestion,
              delta: turn.agent.delta,
              edition: turn.agent.edition,
              elapsedSeconds: turn.agent.elapsedSeconds,
              pacing: turn.agent.pacing,
              stages: turn.agent.stages,
              targets: turn.agent.targets,
              coverage: turn.agent.coverage,
              ...(!d.timed.length
                ? {
                    review: turn.agent.review,
                    checks: turn.agent.findings?.map((q) => ({
                      ...q,
                      reason: annotate(q.reason, turn.links),
                    })),
                  }
                : {}),
            },
          }
        : {}),
      model: turn.model,
      date: turn.date,
      summary: coverage(d.links),
      issues: d.issues,
      topics: d.chapters.length,
    },
  })
  if (rooted) b.cards.push(root)
  const used = new Map<string, Card>()
  const groups: Card[][] = []
  const edgeKeys = new Set<string>()
  const width = 504
  for (const [i, r] of part.entries()) {
    const order = offset + i
    const chapter = r.chapter || 0
    const label =
      serial(chapter) + '  ' + (r.time ? r.time + '  /  ' : '') + short(r.title, r.time ? 31 : 48)
    const g = frame(label, chapter ? chapter - 1 : 5, order + 1)
    const children: Card[] = []
    const graphic =
      !r.part && /picture|visual|画面|镜头/i.test(r.sub) ? turn.agent?.frames?.[chapter] : undefined
    const refs = refIds(r.body + (graphic?.refs.map((n) => '[W' + n + ']').join(' ') || ''))
    const has = refs.some((k) => valid(turn, k))
    const question = isQuestion(r.title) || isQuestion(r.sub)
    const finding = card({
      kind: question ? 'question' : 'note',
      title: short((r.sub || r.title) + (r.part ? ' · ' + (r.part + 1) : ''), 60),
      body: annotate(r.body, links),
      w: width - 40,
      h: Math.max(182, 151 + measure(r.body) * 26) + (question ? 26 : 0),
      color: '#ffffff',
      parentId: g.id,
      groupId: g.id,
      start: r.start,
      end: r.end,
      tags: [question ? 'To report' : has ? 'Check sources' : 'Needs evidence'],
      meta: {
        researchDraft: true,
        researchChapter: chapter,
        section: r.title,
        subheading: r.sub,
        clock: r.time || '',
        citations: refs,
      },
    })
    const place = (c: Card) => {
      c.w = width - 40
      c.groupId = g.id
      c.parentId = finding.id
      children.push(c)
    }
    for (const label of refs) {
      const item = label[1] === 'W' ? resourceFor(turn, label) : undefined
      const local = native(turn, label)
      if (!item && !local) continue
      const key = item?.video ? 'yt:' + item.video : item?.key || label
      let c = used.get(key)
      if (!c) {
        if (item) {
          const l = links[Number(label.slice(2, -1)) - 1]
          c = sourceCard(l, label, turn.date)
          if (item.format === 'PDF') {
            const file = decodeFile(item.url)
            c.title =
              short(label + ' ' + (l.title.length > 100 || l.title.startsWith('#') ? file : l.title), 72) +
              ' · p. ' +
              item.page
          }
          if (item.format === 'Web') c.h = 165
        } else
          c = card({
            kind: 'reference',
            title: label + ' · ' + turn.page,
            body: local!.slice(label.length).trim(),
            color: '#e5f1ff',
            h: 156,
          })
        used.set(key, c)
        place(c)
      }
      if (!edgeKeys.has(finding.id + c.id)) {
        edgeKeys.add(finding.id + c.id)
        link(b, finding, c)
      }
    }
    g.w = width
    g.h = 76 + finding.h + children.reduce((n, c) => n + 18 + c.h, 0)
    b.cards.push(g, finding, ...children)
    groups.push([g, finding, ...children])
  }
  const cols = groups.length < 3 ? groups.length : groups.length === 4 ? 2 : 3
  let y = 0
  for (let j = 0; j < groups.length; j += cols) {
    const row = groups.slice(j, j + cols)
    const h = Math.max(...row.map((a) => a[0].h))
    for (const [k, [g, f, ...cs]] of row.entries()) {
      g.x = k * (width + 52)
      g.y = y
      const before = k ? row[k - 1][0] : groups[j - cols]?.[0] || (rooted ? root : undefined)
      if (before) {
        if (rooted) g.parentId = root.id
        link(b, before, g, k !== 0)
      }
      b.edges.push({ id: uid(), from: g.id, to: f.id, route: { start: 'left', end: 'left' } })
      let top = y + 56
      for (const c of [f, ...cs]) {
        c.x = g.x + 20
        c.y = top
        top += c.h + 18
      }
    }
    y += h + 54
  }
  if (rooted) {
    root.x = -root.w - 52
    const extras = turn.sources.filter(
      (s) => !used.has(s.split(' ')[0]) && !refIds(turn.answer).includes(s.split(' ')[0]),
    )
    if (extras.length) {
      const c = card({
        kind: 'reference',
        title: 'Project sources · ' + turn.page,
        body: extras.join('\n'),
        x: root.x,
        y: root.h + 40,
        w: root.w,
        h: 240,
        parentId: root.id,
      })
      b.cards.push(c)
      link(b, root, c)
    }
  }
  return b
}
function decodeFile(url: string) {
  let name = new URL(url).pathname.split('/').pop() || 'Report'
  try {
    name = decodeURIComponent(name)
  } catch {}
  return name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ')
}
export function researchBoard(turn: Exchange) {
  const d = study(turn)
  return detail(turn, d, d.pieces, d.name, 0, true)
}

// Stamp chapter links with page titles so exported copies remain navigable after ID remapping.
function overview(
  turn: Exchange,
  d: Study,
  rows: Chapter[],
  pages: ReturnType<typeof fresh>[],
  offset: number,
) {
  const b = fresh(
    (d.timed.length ? 'Story map' : 'Overview') +
      (offset ? ' ' + (offset / 8 + 1) : '') +
      ' · ' +
      short(d.name, 44),
  )
  const cols = rows.length > 6 ? 4 : rows.length > 4 ? 3 : 2
  const panels: Card[] = []
  for (const [i, r] of rows.entries()) {
    const seq = offset + i
    const group = d.pieces.filter((p) => p.chapter === r.chapter)
    const first = group.find((p) => p.body.length > 45) || group[0]
    const frameData = turn.agent?.frames?.[r.chapter]
    const checks = turn.agent?.findings
      ?.filter((q) => q.chapter === r.chapter)
      .map((q) => ({
        ...q,
        reason: annotate(q.reason, turn.links),
        ...(q.previous
          ? {
              previous: {
                ...q.previous,
                reason: annotate(
                  [q.previous.reason, ...(q.previous.refs || []).map((n) => '[W' + n + ']')].join(' '),
                  turn.links,
                ),
              },
            }
          : {}),
        assigned: annotate(q.refs.map((n) => '[W' + n + ']').join(' '), turn.links),
      }))
    const studio = !!turn.agent && !!r.time
    const cue = turn.agent && group.find((p) => /picture|illustration|visual cue|画面|镜头/i.test(p.sub))
    const excerpt = plain(first.body)
    const opening = excerpt.match(/^.{52,165}[.!?。！？][”’"]?(?=\s|$)/)?.[0]
    const dest = pages.find((p) => p.cards.some((c) => c.meta?.researchChapter === r.chapter))
    const source = group.flatMap((p) => refIds(p.body)).find((k) => k[1] === 'W' && valid(turn, k))
    const g = frame(
      (group.length === 1 ? '1 note' : group.length + ' notes') +
        '   /   ' +
        (source ? new URL(resourceFor(turn, source)!.url).hostname.replace(/^www\./, '') : 'Review notes'),
      r.chapter ? r.chapter - 1 : 5,
      seq + 1,
    )
    g.x = (i % cols) * 480
    g.y = Math.floor(i / cols) * (studio ? 739 : 489)
    g.w = 436
    g.h = studio ? 697 : 444
    const prev = i % cols ? panels[i - 1] : panels[i - cols]
    if (prev) link(b, prev, g, !!(i % cols))
    panels.push(g)
    const c = card({
      title: studio ? r.title : short(r.title, 66),
      body: studio
        ? frameData?.summary || excerpt.match(/^.{1,140}?[.!?。！？][”’"]?(?=\s|$)/)?.[0] || r.title
        : cue
          ? short(excerpt, 108)
          : opening || short(excerpt, 158),
      w: 394,
      h: studio ? 615 : 364,
      x: g.x + 21,
      y: g.y + 55,
      parentId: g.id,
      groupId: g.id,
      start: r.start,
      end: r.end,
      meta: {
        researchScene: true,
        ...(studio
          ? {
              studio: true,
              frameData,
              pacing: turn.agent?.pacing?.[r.chapter],
              edition: seq === 0 ? turn.agent?.edition : undefined,
              checks,
              frameSources: annotate(
                frameData?.refs.map((n) => '[W' + n + ']').join(' ') || '',
                turn.links,
              ),
              review: seq === 0 ? annotate(turn.agent?.review || '', turn.links) : undefined,
            }
          : {}),
        ...(cue
          ? {
              pictureCue: short(
                plain(
                  cue.body.replace(/^TIMING\s*\|\s*pause=\d+\s*\|\s*guest=\d+\s*\|\s*demo=\d+\s*$/gim, ''),
                ),
                66,
              ),
            }
          : {}),
        sequence: seq + 1,
        total: d.timed.length || d.chapters.length,
        clock: r.time || '',
        destination: dest?.title,
        destinationId: dest?.id,
        researchChapter: r.chapter,
        publisher: source ? new URL(resourceFor(turn, source)!.url).hostname.replace(/^www\./, '') : '',
        model: turn.model,
      },
    })
    b.cards.push(g, c)
  }
  return b
}
// All timed scenes, sources and production notes remain ordinary editable nodes.
// Use the same scene metadata and checks as the paginated reader.
function oneSheet(turn: Exchange, d: Study) {
  const rows = d.timed.length ? d.timed : d.chapters
  if (!rows.length) return detail(turn, d, d.pieces, d.name, 0, true)
  const b = overview(turn, d, rows, [], 0)
  b.title = short(d.name, 68)
  const panels = b.cards.filter((c) => c.meta?.researchScene)
  const groups = b.cards.filter((c) => c.kind === 'group')
  b.edges = []
  const root = detail(turn, d, [], d.name, 0, true).cards.find((c) => c.meta?.researchRoot)!
  const cols = Math.min(rows.length, rows.length === 4 ? 2 : 3)
  const W = 832,
    H = 984,
    dx = 884,
    dy = 1040,
    span = (cols - 1) * dx + W
  const placed = new Set<string>()
  const links = turn.links || []
  const idKey = (l: WebLink) => (resource(l)?.format === 'YouTube' ? recordKey(l) : resource(l)?.key)
  function add(g: Card, c: Card, x: number, y: number, w: number, h: number, parent: Card = g) {
    Object.assign(c, { x: g.x + x, y: g.y + y, w, h, parentId: parent.id, groupId: g.id })
    if (!b.cards.includes(c)) b.cards.push(c)
  }
  function note(title: string, body: string, meta: Record<string, unknown> = {}) {
    return card({ title, body: annotate(body, links), meta: { researchDraft: true, ...meta } })
  }
  const labels = outlineLabels(turn.originalQuestion || turn.question)
  for (const [i, r] of rows.entries()) {
    const g = groups[i],
      scene = panels[i],
      line = Math.floor(i / cols)
    const x = (line % 2 ? cols - 1 - (i % cols) : i % cols) * dx
    const parts = d.rows.filter((p) => p.chapter === r.chapter)
    const voice = parts.filter((p) => /presenter|narration|voice.?over|主持|旁白|口播/i.test(p.sub))
    const pictures = parts.filter((p) => /picture|visual|画面|镜头/i.test(p.sub))
    const evidence = parts.filter((p) => !voice.includes(p) && !pictures.includes(p))
    const full = (list: Chapter[]) => list.map((p) => p.body).join('\n\n')
    const refs = refIds(full([...pictures, ...parts]) + String(scene.meta?.frameSources || ''))
    const available = refs
      .map((k) => ({ k, l: links[Number(k.slice(2, -1)) - 1] }))
      .filter(({ k, l }) => k[1] === 'W' && l && resource(l) && !placed.has(idKey(l)!))
    const asset =
      available.find(({ l }) => ['Image', 'YouTube'].includes(resource(l)!.format)) ||
      available.find(({ l }) => resource(l)!.format === 'PDF') ||
      available[0]
    const heading = descriptiveTitle(
      r.title,
      full(voice) || full(parts),
      turn.agent?.frames?.[r.chapter]?.caption,
      labels.length === rows.length ? labels[i] : undefined,
    )
    scene.title = heading
    scene.meta = { ...scene.meta, inlineScene: true, destination: undefined, destinationId: undefined }
    g.title = serial(i + 1) + '   /   ' + heading
    Object.assign(g, { x, y: line * dy, w: W, h: H })
    if (i) {
      const prev = groups[i - 1]
      if (i % cols && line % 2) {
        link(b, prev, g, true)
        b.edges.at(-1)!.route = { start: 'left', end: 'right' }
      } else link(b, prev, g, !!(i % cols))
    }
    add(g, scene, 20, 54, 386, 608)
    const meta = { researchChapter: r.chapter, clock: r.time || '', section: heading }
    const narration = note(
      voice.length ? 'Presenter' : 'Notes',
      full(voice.length ? voice : evidence) || full(parts),
      { ...meta, subheading: voice.length ? 'Presenter' : 'Notes', inlineScript: true },
    )
    add(g, narration, 426, 54, 386, 608, scene)
    link(b, scene, narration, true)
    const picture = full(pictures)
      .replace(/^TIMING\s*\|.*$/gim, '')
      .replace(/^(?:CUE|PROP|ASK)\s*\|\s*/gim, '')
      .trim()
    const proof = voice.length ? full(evidence) : ''
    const extra = note(
      'Evidence & direction',
      [proof, picture].filter(Boolean).join('\n\n') || 'Check references before recording.',
      { ...meta, subheading: 'Evidence & picture' },
    )
    add(g, extra, asset ? 426 : 20, 682, asset ? 386 : 792, 282, narration)
    link(b, narration, extra)
    if (asset) {
      const c = sourceCard(asset.l, asset.k, turn.date)
      c.meta = { ...c.meta, researchChapter: r.chapter }
      placed.add(idKey(asset.l)!)
      add(g, c, 20, 682, 386, 282, scene)
      link(b, scene, c)
    }
  }
  const tail = d.timed.length ? d.rows.filter((p) => !p.time) : []
  const desk = frame('Production desk', 4, rows.length + 1)
  Object.assign(desk, { x: 0, y: Math.ceil(rows.length / cols) * dy, w: span, h: 385 })
  b.cards.push(desk)
  const notes = tail.filter(
    (p) => !/(?:preliminary checks|查证与更新|^documents|^photographs|^video references)/i.test(p.title),
  )
  const others = tail.filter((p) => !notes.includes(p))
  const format = (ps: Chapter[]) => ps.map((p) => '**' + (p.sub || p.title) + '**\n' + p.body).join('\n\n')
  function deskNotes(label: string, rows: Chapter[]) {
    if (!rows.length) return []
    if (measure(format(rows)) <= 13) return [note(label, format(rows))]
    return rows
      .flatMap(fragments)
      .map((p, i) => note((p.sub || p.title || label) + ' · ' + serial(i + 1), p.body))
  }
  const docs = [root, ...deskNotes('Production notes', notes), ...deskNotes('Source notes', others)]
  const columns = Math.min(docs.length, cols === 1 ? 1 : cols * 2)
  const w = Math.floor((span - 20) / columns) - 20
  const height = docs.length > 3 ? 390 : 309
  desk.h = 68 + Math.ceil(docs.length / columns) * (height + 17)
  docs.forEach((c, i) =>
    add(desk, c, 20 + (i % columns) * (w + 20), 54 + Math.floor(i / columns) * (height + 17), w, height),
  )
  const pool: Card[] = []
  for (const k of refIds(
    d.rows.map((p) => p.body).join('\n') + ' ' + panels.map((c) => c.meta?.frameSources).join(' '),
  )) {
    if (k[1] !== 'W') {
      const s = native(turn, k)
      if (s)
        pool.push(
          card({
            kind: 'reference',
            title: k + ' · ' + turn.page,
            body: s.slice(k.length).trim(),
            h: 180,
          }),
        )
      continue
    }
    const l = links[Number(k.slice(2, -1)) - 1]
    const key = l && idKey(l)
    if (!key || placed.has(key)) continue
    placed.add(key)
    pool.push(sourceCard(l, k, turn.date))
  }
  if (pool.length) {
    const rack = frame('Sources   /   ' + pool.length + ' additional references', 5, rows.length + 2)
    Object.assign(rack, { x: 0, y: desk.y + desk.h + 48, w: span })
    b.cards.push(rack)
    pool.sort((a, b) => b.h - a.h)
    let y = 55
    for (let i = 0; i < pool.length; i += 2 * cols) {
      const row = pool.slice(i, i + 2 * cols),
        h = Math.max(...row.map((x) => x.h))
      row.forEach((c, j) =>
        add(
          rack,
          c,
          20 + j * Math.floor((span - 20) / (cols * 2)),
          y,
          Math.floor((span - 20) / (cols * 2)) - 20,
          h,
        ),
      )
      y += h + 18
    }
    rack.h = y
    link(b, desk, rack)
  }
  return b
}

export function researchPlan(
  turn: Exchange,
  single = turn.composition
    ? true
    : turn.brief?.layout
      ? turn.brief.layout === 'single'
      : onePage(turn.question + ' ' + (turn.originalQuestion || '')),
) {
  const d = study(turn),
    pages: ReturnType<typeof fresh>[] = []
  let composed
  if (single && turn.composition) {
    try {
      composed = composeBoard(turn)
    } catch {
      d.issues.push('The interactive layout was incomplete. Showing the research draft instead.')
    }
  }
  const long = d.pieces.length > 6 || d.timed.length > 1 || d.links.length > 7
  if (composed) {
    if(composed.board.cards.some(c=>c.meta?.boardLayout)){
      d.issues=d.issues.filter(i=>!/^\d+ notes have no direct citation/.test(i))
      d.gaps=d.gaps.filter(p=>![p.title,p.sub,p.body].some(s=>/^(draft|proposal|proposed|storyboard|shot|narration|voiceover|scout|if |estimate|plan|question|assumption|contingency|rain plan|拟议|计划|分镜|旁白|建议|预估)/i.test((s||'').trim())))
      if(d.gaps.length)d.issues.push(d.gaps.length+' research excerpts to review for sourcing. See Evidence review.')
    }
    pages.push(composed.board)
  }
  else if (single) pages.push(oneSheet(turn, d))
  else if (!long) pages.push(detail(turn, d, d.pieces, d.name, 0, true))
  else {
    const batches: Piece[][] = []
    for (const chapter of d.chapters) {
      const parts = d.pieces.filter((p) => p.chapter === chapter.chapter)
      const last = batches.at(-1)
      if (
        last &&
        last.length + parts.length <= 6 &&
        (!d.timed.length || (!chapter.time && !last[0].time))
      ) {
        last.push(...parts)
      } else {
        if (turn.agent && (chapter.time || (d.timed.length && parts.length <= 18))) batches.push(parts)
        else for (let i = 0; i < parts.length; i += 6) batches.push(parts.slice(i, i + 6))
      }
    }
    let offset = 0
    for (const part of batches) {
      const name =
        serial(pages.length + 1) +
        ' · ' +
        short(part[0].title, 48) +
        (part[0].part ? ' · ' + (part[0].part + 1) : '') +
        ' · ' +
        short(d.name, 21)
      pages.push(detail(turn, d, part, name, offset, offset === 0))
      offset += part.length
    }
    const outline = d.timed.length ? d.timed : d.chapters
    const maps = []
    for (let i = 0; i < outline.length; i += 8)
      maps.push(overview(turn, d, outline.slice(i, i + 8), pages, i))
    for (const page of pages) {
      const marker = page.cards.find((c) => c.meta?.researchTopic)
      const map = maps.find((m) => m.cards.some((c) => c.meta?.destinationId === page.id)) || maps[0]
      if (marker && map) marker.meta = { ...marker.meta, destination: map.title, destinationId: map.id }
    }
    pages.unshift(...maps)
  }
  return {
    single,
    pages,
    agent: turn.agent,
    allLinks: turn.links || [],
    checks:turn.checks,
    blockers:[...new Set([
      ...(composed?.defects||[]).filter(i=>!/No direct schedule link|Check (breakfast|lunch|dinner) slot/.test(i)),
      ...(turn.issues||[]).filter(s=>/Update check (incomplete|could not)|could not finish the interactive layout/.test(s)),
      ...(turn.checks||[]).filter(c=>c.status!=='Supported').map(c=>c.status+' · '+c.text),
      ...(!composed && turn.composition?['The interactive design could not be opened.']:[])
    ])],
    composed: !!composed,
    hasComposition: !!turn.composition,
    designMs: turn.designMs, designModel: turn.model,
    issues: composed ? [...new Set([...d.issues, ...composed.issues])] : d.issues,
    chapters: d.chapters,
    scenes: composed?.scenes ?? d.timed.length,
    summary: coverage(composed?[...(turn.assets||[]),...d.links]:d.links),
    gaps: d.gaps,
    links: d.links,
  }
}
