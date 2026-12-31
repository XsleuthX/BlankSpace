import { coverage, resource, sourceCard } from './researchSources'
import { card, fresh, uid, web, type Card } from './model'
import type { Exchange } from './conversation'
import type { WebLink } from './personal.mjs'

// Only source URLs returned by the search API are converted into web-link cards.
export function annotate(s: string, links: WebLink[] = []) {
  return s
    .replace(/!?\[([^\]\n]*)\]\(https?:\/\/[^)\n]*\)/gi, '$1')
    .replace(/\[W(\d+)\]/g, (label, n) => {
      const url = web(links[Number(n) - 1]?.url)
      return url ? label + '(' + url.replaceAll('(', '%28').replaceAll(')', '%29') + ')' : label
    })
}
export function sections(answer: string) {
  const rows: { title: string; body: string }[] = []
  const lines = answer.trim().split(/\n/)
  let title = ''
  if (/^# /.test(lines[0])) title = lines.shift()!.slice(2).trim()
  let head = '',
    body: string[] = []
  function flush() {
    const value = body.join('\n').trim()
    if (head || value) rows.push({ title: head || 'Findings', body: value })
    head = ''
    body = []
  }
  for (const line of lines) {
    const heading = /^#{1,3}\s+(.+)/.exec(line)
    if (heading && rows.length < 11) {
      flush()
      head = heading[1].trim()
    } else body.push(line)
  }
  flush()
  if (rows.length === 1 && rows[0].body) {
    const chunks = rows[0].body.split(/\n\s*\n/).filter(Boolean)
    if (chunks.length > 1)
      return {
        title,
        rows: chunks.slice(0, 8).map((s, i) => ({
          title: i ? 'Finding ' + (i + 1) : rows[0].title,
          body: i === 7 ? chunks.slice(7).join('\n\n') : s,
        })),
      }
  }
  return { title, rows }
}
// Keep every citation linked to its finding. Repeated URLs share a card even when
// the publisher supplied tracking parameters or two topics cite the same source.
export function researchBoard(turn: Exchange) {
  const { title, rows } = sections(turn.answer)
  const name = (
    title.replace(/\[W\d+\]/g, '').trim() ||
    turn.originalQuestion ||
    turn.question ||
    'Research'
  )
    .replace(/\s+/g, ' ')
    .slice(0, 72)
  const board = fresh(name)
  const links = turn.links || []
  const seen = new Map<string, Card>()
  const root = card({
    title: name,
    body:
      (turn.originalQuestion || turn.question) +
      (turn.originalQuestion ? '\n\nRevision · ' + turn.question : ''),
    w: 348,
    h: 302,
    color: '#eee9ff',
    tags: ['Research brief'],
    meta: { researchRoot: true, model: turn.model, date: turn.date },
  })
  board.cards.push(root)
  const linked = new Set<string>()
  const connect = (a: Card, b: Card, right: boolean) => {
    const key = a.id + ':' + b.id
    if (linked.has(key)) return
    linked.add(key)
    board.edges.push({
      id: uid(),
      from: a.id,
      to: b.id,
      route: right ? { start: 'right', end: 'left' } : { start: 'left', end: 'right' },
    })
  }
  const columns: [Card[][], Card[][]] = [[], []]
  const height = [0, 0]
  const palette = ['#e8f0ff', '#e5f6ee', '#ffeedf', '#f1eaff', '#fce8ef', '#e0f3f8']
  const titleIds = [...title.matchAll(/\[W(\d+)\]/g)].map((m) => m[0])
  if (!rows.length) rows.push({ title: 'Findings', body: turn.answer })
  if (titleIds.length) rows[0].body += ' ' + titleIds.join(' ')
  const project = new Map<string, Card>()
  for (const [i, row] of rows.entries()) {
    const section = row.title.replace(/\[W\d+\]/g, '').trim() || 'Findings'
    const question = /questions?|unknown|verify|待查|待核|问题|追问|疑问|待确认/i.test(section)
    const side = height[1] <= height[0] ? 1 : 0,
      right = side === 1
    const frame = card({
      kind: 'group',
      title: String(i + 1).padStart(2, '0') + '  ' + section,
      meta: { frame: true, researchTopic: i + 1, frameFill: palette[i % palette.length] },
      color: ['#83a8dd', '#74bf96', '#e5ae78', '#b6a0dc', '#db8ca9', '#6fbacb'][i % palette.length],
      parentId: root.id,
    })
    const text = row.title + ' ' + row.body
    const has = Array.from(text.matchAll(/\[W(\d+)\]/g)).some((m) => web(links[Number(m[1]) - 1]?.url))
    const finding = card({
      kind: question ? 'question' : 'note',
      title: section,
      body: annotate(row.body, links),
      w: 368,
      h: Math.min(465, Math.max(186, 125 + Math.ceil(row.body.length / 38) * 21)),
      color: question ? '#fff3cc' : '#ffffff',
      parentId: frame.id,
      groupId: frame.id,
      tags: [question ? 'To report' : has ? 'Check sources' : 'Needs evidence'],
      meta: { researchDraft: true },
    })
    const children: Card[] = []
    function place(c: Card) {
      c.groupId = frame.id
      c.parentId = finding.id
      children.push(c)
    }
    for (const match of text.matchAll(/\[([WSV])(\d+)\]/g)) {
      const n = Number(match[2])
      if (match[1] !== 'W') {
        const label = turn.sources.find((l) => l.startsWith(match[0] + ' '))
        if (!label) continue
        let ref = project.get(match[0])
        if (!ref) {
          ref = card({
            kind: 'reference',
            title: match[0] + ' · ' + turn.page,
            body: label.slice(match[0].length).trim(),
            color: '#e5f1ff',
            w: 322,
            h: 155,
          })
          project.set(match[0], ref)
          place(ref)
        }
        if (ref.groupId === frame.id) connect(finding, ref, right)
        else connect(finding, ref, ref.x > frame.x)
        continue
      }
      const link = links[n - 1],
        item = link && resource(link)
      if (!item) continue
      let ref = seen.get(item.key)
      if (!ref) {
        ref = sourceCard(link, match[0], turn.date)
        seen.set(item.key, ref)
        place(ref)
      }
      if (ref.groupId === frame.id) connect(finding, ref, right)
      else connect(finding, ref, ref.x > frame.x)
    }
    frame.w = children.length ? 800 : 426
    const stack = children.reduce((h, c) => h + c.h + 16, -16)
    const inner = Math.max(stack, finding.h)
    frame.h = inner + 86
    frame.x = right ? root.w + 126 : -126 - frame.w
    frame.y = height[side]
    finding.x = right ? frame.x + 28 : frame.x + frame.w - 28 - finding.w
    finding.y = frame.y + 60 + (inner - finding.h) / 2
    let top = frame.y + 60 + (inner - stack) / 2
    for (const c of children) {
      c.x = right ? frame.x + frame.w - 26 - c.w : frame.x + 26
      c.y = top
      top += c.h + 16
    }
    // The frame doubles as the hub when the section is collapsed.
    connect(root, frame, right)
    board.edges.push({
      id: uid(),
      from: frame.id,
      to: finding.id,
      route: right ? { start: 'left', end: 'left' } : { start: 'right', end: 'right' },
    })
    const group = [frame, finding, ...children]
    columns[side].push(group)
    height[side] += frame.h + 52
    board.cards.push(...group)
  }
  columns.forEach((groups, i) => {
    for (const g of groups) for (const c of g) c.y += Math.round((root.h - height[i] + 52) / 2)
  })
  const leftover = turn.sources.filter((s) => !project.has(s.split(' ')[0]))
  if (leftover.length) {
    const c = card({
      kind: 'reference',
      title: 'Project sources · ' + turn.page,
      body: leftover.join('\n'),
      x: 0,
      y: root.h + 92,
      w: root.w,
      h: 220,
      parentId: root.id,
      color: '#e3f2ff',
    })
    board.cards.push(c)
    board.edges.push({ id: uid(), from: root.id, to: c.id })
  }
  root.meta = {
    ...root.meta,
    summary: coverage(links.filter((link) => seen.has(resource(link)?.key || ''))),
    topics: rows.length,
    issues: turn.issues || [],
  }
  return board
}
