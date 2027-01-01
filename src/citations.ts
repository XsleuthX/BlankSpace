import type { Card, Edge } from './model'

// Only fold research citations. Never suppress a manually linked file, clip or storyboard reference.
export function citationIndex(cards: Card[], edges: Edge[]) {
  const sources = new Map(
    cards.filter((c) => c.meta?.researchSource && ['source', 'pdf'].includes(c.kind)).map((c) => [c.id, c]),
  )
  const hidden = new Set<string>()
  const refs = new Map<string, Card[]>()
  for (const e of edges) {
    const source = sources.get(e.to) || sources.get(e.from)
    if (!source || !/^(source|evidence(?: lead)?|citation|reference|check source)$/i.test(e.label || ''))
      continue
    hidden.add(e.id)
    const key = e.to === source.id ? e.from : e.to
    const links = refs.get(key) || []
    if (!links.includes(source)) links.push(source)
    refs.set(key, links)
  }
  return { hidden, refs }
}
