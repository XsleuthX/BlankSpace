import * as Y from 'yjs'
import { fresh, type Board, type Card, type Edge } from './model'
import { parse } from './schema'

const sampleIds = new Set([
  'city',
  'train',
  'cook',
  'lantern',
  'studioVideo',
  'studioAudio',
  'studioPoster',
  'studioPDF',
])
const local = Symbol('editor')
type Item = Card | Edge
type Fields = Y.Map<any>
const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const restricted =
  /^(?:__proto__|constructor|prototype|assetId|media|apiKey|accessToken|authorization|password|secret|token|credentials?|privateKey|raw|pcm)$/i
const clean = (key: string, v: unknown) =>
  restricted.test(key) || (typeof v === 'string' && /^(?:blob:|data:)/i.test(v)) ? undefined : v
function fields(c: Item): Record<string, any> {
  const { id, ...props } = c
  const out = JSON.parse(JSON.stringify(props, clean))
  if ('kind' in c && c.assetId && sampleIds.has(c.assetId)) out.demo = c.assetId
  return out
}
// Replace only the changed run. Avoid bisecting a surrogate pair during collaborative edits.
function splice(text: Y.Text, value: string) {
  const old = text.toString()
  if (old === value) return
  const before = Array.from(old),
    after = Array.from(value)
  let start = 0,
    tail = 0
  const end = Math.min(before.length, after.length)
  while (start < end && before[start] === after[start]) start++
  while (tail < end - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  const offset = before.slice(0, start).join('').length
  const n = before.slice(start, before.length - tail).join('').length
  if (n) text.delete(offset, n)
  const add = after.slice(start, after.length - tail).join('')
  if (add) text.insert(offset, add)
}
function write(map: Fields, prev: Record<string, any>, next: Record<string, any>, meta = false) {
  for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (equal(prev[k], next[k])) continue
    const value = next[k]
    if (
      meta &&
      k === 'events' &&
      Array.isArray(value) &&
      value.every((e) => typeof e?.id === 'string' && e.id)
    ) {
      const existing = map.get(k)
      if (!(existing instanceof Y.Map)) map.set(k, new Y.Map())
      const events = map.get(k) as Y.Map<Fields>
      const old = new Map<string, any>(
        (existing instanceof Y.Map ? prev.events || [] : []).map((e: any) => [e.id, e]),
      )
      value.forEach(({ id, ...props }, rank) => {
        if (!events.has(id)) events.set(id, new Y.Map())
        const before = old.get(id) || {}
        const event = events.get(id)!
        write(event, { ...before, id: undefined }, props, true)
        if (event.get('rank') !== rank) event.set('rank', rank)
        old.delete(id)
      })
      for (const id of old.keys()) events.delete(id)
    } else if (k === 'meta' && !meta) {
      if (!map.has(k)) map.set(k, new Y.Map())
      write(map.get(k), prev[k] || {}, value || {}, true)
    } else if (!meta && ['title', 'body', 'translation'].includes(k)) {
      if (!map.has(k)) map.set(k, new Y.Text())
      splice(map.get(k), value || '')
    } else if (value === undefined) map.delete(k)
    else map.set(k, value)
  }
}
function patch(set: Y.Map<Fields>, before: Item[], after: Item[]) {
  if (before === after) return
  const old = new Map(before.map((c, i) => [c.id, { c, i }]))
  after.forEach((c, i) => {
    const prior = old.get(c.id)
    old.delete(c.id)
    if (prior?.c === c && prior.i === i) return
    let row = set.get(c.id)
    if (!row) {
      row = new Y.Map()
      set.set(c.id, row)
      row.set('meta', new Y.Map())
    }
    if (prior?.i !== i) row.set('rank', i)
    write(row, prior ? fields(prior.c) : {}, fields(c))
  })
  for (const id of old.keys()) set.delete(id)
}
function ordered(set: Y.Map<Fields>): any[] {
  return [...set.entries()]
    .sort(([a, x], [b, y]) => x.get('rank') - y.get('rank') || (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, row]) => {
      const { rank, demo, ...props } = row.toJSON()
      const meta = row.get('meta')
      if (meta instanceof Y.Map && meta.get('events') instanceof Y.Map)
        props.meta.events = ordered(meta.get('events'))
      return { ...props, id }
    })
}

export class SharedPage {
  doc = new Y.Doc()
  cards = this.doc.getMap<Fields>('cards')
  edges = this.doc.getMap<Fields>('edges')
  info = this.doc.getMap<string>('info')
  undo = new Y.UndoManager([this.cards, this.edges], {
    trackedOrigins: new Set([local]),
    captureTimeout: 800,
  })
  files = new Map<string, string>()
  private key = ''
  seed(b: Board) {
    this.doc.transact(() => {
      this.info.set('title', b.title)
      this.info.set('version', '1')
      this.keepFiles(b)
      patch(this.cards, [], b.cards)
      patch(this.edges, [], b.edges)
    }, 'seed')
  }
  private keepFiles(b: Board) {
    for (const c of b.cards) {
      if (c.assetId && !sampleIds.has(c.assetId)) this.files.set(c.id, c.assetId)
      else this.files.delete(c.id)
    }
  }
  edit(before: Board, next: Board, key = '') {
    if (!key || this.key !== key) this.undo.stopCapturing()
    this.key = key
    this.keepFiles(next)
    this.doc.transact(() => {
      patch(this.cards, before.cards, next.cards)
      patch(this.edges, before.edges, next.edges)
    }, local)
  }
  receive(update: Uint8Array) {
    Y.applyUpdate(this.doc, update, 'remote')
  }
  snapshot() {
    return Y.encodeStateAsUpdate(this.doc)
  }
  read(base: Board = fresh()): Board {
    if (this.info.get('version') !== '1' || this.cards.size > 5000 || this.edges.size > 12000)
      throw Error('Unsupported live page.')
    const cards = ordered(this.cards),
      edges = ordered(this.edges).filter((e: any) => this.cards.has(e.from) && this.cards.has(e.to))
    const result = parse({ version: 2, cards, edges, title: this.info.get('title') }, 'Live page')
    const prev = new Map(base.cards.map((c) => [c.id, c]))
    for (let i = 0; i < result.cards.length; i++) {
      const c = result.cards[i],
        demo = this.cards.get(c.id)?.get('demo')
      delete c.media
      c.assetId = sampleIds.has(demo) ? demo : this.files.get(c.id)
      if (c.parentId && !this.cards.has(c.parentId)) delete c.parentId
      if (c.groupId && !this.cards.has(c.groupId)) delete c.groupId
      const old = prev.get(c.id)
      if (old && equal(c, old)) result.cards[i] = old
    }
    return { ...base, title: result.title, cards: result.cards, edges: result.edges, updated: Date.now() }
  }
  dispose() {
    this.undo.destroy()
    this.doc.destroy()
    this.files.clear()
  }
}
