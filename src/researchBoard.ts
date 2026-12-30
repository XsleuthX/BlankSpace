import { card, fresh, uid, web, type Card } from './model'
import type { Exchange } from './conversation'
import type { WebLink } from './personal.mjs'

// Only source URLs returned by the search API are converted into web-link cards.
export function annotate(s: string, links: WebLink[] = []) {
  return s.replace(/\[W(\d+)\]/g, (label, n) => {
    const url = web(links[Number(n) - 1]?.url)
    return url ? label + '(' + url.replaceAll('(', '%28').replaceAll(')', '%29') + ')' : label
  })
}
function sections(answer: string) {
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
export function researchBoard(turn: Exchange) {
  const { title, rows } = sections(turn.answer)
  const board = fresh((title || turn.question || 'Research').replace(/\s+/g, ' ').slice(0, 72))
  const refs = new Map<number, Card>()
  const root = card({
    title: board.title,
    body: turn.question + '\n\nAI draft · ' + turn.model + '\nCheck claims against original sources.',
    w: 326,
    h: 260,
    color: '#eae4ff',
    tags: ['Research brief'],
  })
  board.cards.push(root)
  function connect(from: Card, to: Card) {
    board.edges.push({ id: uid(), from: from.id, to: to.id })
  }
  let y = 0,
    sy = 0
  for (const row of rows) {
    const question = /questions?|unknown|verify|待查|待核|问题|追问|疑问|待确认/i.test(row.title)
    const c = card({
      kind: question ? 'question' : 'note',
      title: row.title,
      body: annotate(row.body, turn.links),
      x: 430,
      y,
      w: 415,
      h: Math.min(520, Math.max(165, 118 + Math.ceil(row.body.length / 37) * 21)),
      color: question ? '#fff3bb' : '#ffffff',
      parentId: root.id,
      tags: ['AI draft'],
      meta: { researchDraft: true },
    })
    board.cards.push(c)
    connect(root, c)
    const ids = new Set([...(row.title + ' ' + row.body).matchAll(/\[W(\d+)\]/g)].map((m) => Number(m[1])))
    for (const n of ids) {
      const link = turn.links?.[n - 1]
      if (!link || !web(link.url)) continue
      let ref = refs.get(n)
      if (!ref) {
        sy = Math.max(sy, y)
        ref = card({
          kind: 'source',
          title: '[W' + n + '] ' + link.title,
          url: link.url,
          body: '',
          color: '#dcf5ea',
          x: 958,
          y: sy,
          w: 320,
          h: 168,
          parentId: c.id,
          meta: { verification: 'Unchecked', accessedOn: turn.date },
        })
        sy += 192
        refs.set(n, ref)
        board.cards.push(ref)
      }
      connect(c, ref)
    }
    y += c.h + 40
  }
  if (turn.sources.length) {
    const source = card({
      kind: 'reference',
      title: 'Project sources · ' + turn.page,
      body: turn.sources.join('\n'),
      x: 0,
      y: 304,
      w: 326,
      h: 260,
      parentId: root.id,
      color: '#dceefa',
    })
    board.cards.push(source)
    connect(root, source)
  }
  return board
}
