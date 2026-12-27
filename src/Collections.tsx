import { timelineSummary } from './timeline'
import { nodeSummary } from './nodes'
import { useEffect, useMemo, useRef, useState, type MouseEvent, type DragEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ExternalLink,
  GripVertical,
  Images,
  ListFilter,
  LockKeyhole,
  Maximize2,
  Pencil,
  Play,
  Search,
  SearchX,
  Table2,
  X,
} from 'lucide-react'
import { type Card, type Kind, kinds, time, titleOf, web } from './model'
import { icons, label, Photo } from './Cards'
import './collections.css'

type Props = {
  view: 'table' | 'mood'
  cards: Card[]
  all: Card[]
  selected: string[]
  select: (ids: string[]) => void
  edit: (id: string) => void
  change: (id: string, patch: Partial<Card>) => void
  open: (id: string) => void
  reorder: (fromId: string, beforeId: string) => void
}

type Order = 'board' | 'title' | 'kind' | 'group' | 'start' | 'speaker'
type Filter = Kind | 'all' | 'visual'
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const orderLabels: Record<Order, string> = {
  board: 'Board order',
  title: 'Title',
  kind: 'Type',
  group: 'Group',
  start: 'Timecode',
  speaker: 'Speaker',
}
const isVisual = (c: Card) =>
  !!c.mediaType || ['shot', 'image', 'video', 'reference', 'source', 'pdf'].includes(c.kind)
const hasPhoto = (c: Card) => c.mediaType === 'image' && !!(c.assetId || web(c.url))
const hasPreview = (c: Card) => !!c.mediaType && !!(c.assetId || (c.mediaType !== 'pdf' && web(c.url)))
const cardCount = (n: number) => n.toLocaleString() + (n === 1 ? ' card' : ' cards')

function details(c: Card, byId: Map<string, Card>, index: number) {
  const parent = (c.groupId && byId.get(c.groupId)) || (c.parentId && byId.get(c.parentId))
  const group = parent ? titleOf(parent) : typeof c.meta?.sceneName === 'string' ? c.meta.sceneName : ''
  const url = c.url ? web(c.url) : ''
  const host = url ? new URL(url).hostname.replace(/^www\./i, '') : ''
  const title = titleOf(c)
  const summary =
    (c.title ? c.body : c.body.slice(title.length)).trim() ||
    (c.kind === 'timeline' ? timelineSummary(c) : nodeSummary(c)) ||
    c.translation ||
    host
  return {
    c,
    index,
    title,
    summary,
    url,
    host,
    group,
    groupId: parent ? parent.id : group,
    kind: label(c.kind),
    speaker: c.speaker || '',
  }
}
type Item = ReturnType<typeof details>

function Thumbnail({ item, open }: { item: Item; open: Props['open'] }) {
  const { c, title, host } = item
  if (hasPhoto(c)) return <Photo c={c} open={() => open(c.id)} />
  const swatches = c.meta?.palette && c.body.match(/#[\da-f]{6}/gi)
  if (Array.isArray(swatches))
    return (
      <div className="bc-swatches">
        {swatches.map((color, i) => (
          <div style={{ backgroundColor: color }} title={color} key={i} />
        ))}
      </div>
    )
  const Icon = icons[c.kind]
  const caption = host || (c.kind === 'shot' ? 'Awaiting frame' : label(c.kind))
  if (c.kind === 'shot' && !hasPreview(c) && c.body.trim())
    return (
      <div className="bc-placeholder bc-shot">
        <p title={c.body}>{c.body}</p>
        <span>{caption}</span>
      </div>
    )
  return (
    <div className="bc-placeholder" style={c.color ? { backgroundColor: c.color + '40' } : undefined}>
      {hasPreview(c) ? (
        <button
          type="button"
          className="bc-play"
          aria-label={'Preview ' + title}
          onClick={(e) => {
            e.stopPropagation()
            open(c.id)
          }}
        >
          {c.mediaType === 'pdf' ? <Maximize2 size={20} /> : <Play size={20} />}
        </button>
      ) : (
        <Icon size={26} strokeWidth={1.5} />
      )}
      <span>{caption}</span>
    </div>
  )
}

export function Collections(props: Props) {
  return <CollectionView key={props.view} {...props} />
}

function CollectionView({ view, cards, all, selected, select, edit, change, open, reorder }: Props) {
  const mood = view === 'mood'
  const pageSize = mood ? 48 : 80
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>(mood ? 'visual' : 'all')
  const [order, setOrder] = useState<Order>('board')
  const [descending, setDescending] = useState(false)
  const [page, setPage] = useState(0)
  const [drop, setDrop] = useState<{ id: string; after: boolean }>()
  const dragging = useRef('')
  const anchor = useRef('')
  const scroll = useRef<HTMLDivElement>(null)
  const selectedIds = useMemo(() => new Set(selected), [selected])
  const items = useMemo(() => {
    const byId = new Map(all.map((c) => [c.id, c]))
    return cards.map((c, i) => details(c, byId, i))
  }, [cards, all])
  const types = useMemo(() => new Set(cards.map((c) => c.kind)), [cards])
  const hasGroup = items.some((i) => i.group)
  const hasTime = items.some((i) => i.c.start != null)
  const hasSpeaker = items.some((i) => i.speaker)
  const hasTags = items.some((i) => i.c.tags?.length)
  const bilingual = !mood && items.some((i) => i.c.translation?.trim())
  const search = query.trim().toLocaleLowerCase()
  const manual = order === 'board' && !search && filter === 'all'

  // Keep the underlying board order intact. Sorting and filtering are view-only.
  const rows = useMemo(() => {
    const result = items.filter(({ c, title, kind, group, url }) => {
      if (filter === 'visual' ? !isVisual(c) : filter !== 'all' && c.kind !== filter) return false
      if (!search) return true
      return [
        title,
        c.body,
        c.translation,
        c.speaker,
        c.tags?.join(' '),
        kind,
        group,
        url,
        time(c),
        c.meta?.assetName,
        c.kind === 'timeline' ? timelineSummary(c) : nodeSummary(c),
      ].some((s) => typeof s === 'string' && s.toLocaleLowerCase().includes(search))
    })
    if (order !== 'board')
      result.sort((a, b) => {
        const x = order === 'start' ? a.c.start : a[order]
        const y = order === 'start' ? b.c.start : b[order]
        if (x == null || x === '') return y == null || y === '' ? 0 : 1
        if (y == null || y === '') return -1
        const comparison =
          typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
        return descending ? -comparison : comparison
      })
    if (!mood) return result
    // Group before pagination so Shift-selection follows the gallery's actual reading order.
    const groups = new Map<string, Item[]>()
    for (const item of result) {
      if (!groups.has(item.groupId)) groups.set(item.groupId, [])
      groups.get(item.groupId)!.push(item)
    }
    return [...groups.values()].flat()
  }, [items, filter, search, order, descending, mood])

  const pages = Math.ceil(rows.length / pageSize)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * pageSize
  const visible = rows.slice(start, start + pageSize)
  const sections: Item[][] = []
  if (mood)
    for (const row of visible) {
      const last = sections.at(-1)
      if (!last || last[0].groupId !== row.groupId) sections.push([row])
      else last.push(row)
    }
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [current, search, filter, order, descending])
  useEffect(() => {
    if (page !== current) setPage(current)
  }, [page, current])
  const checked = visible.filter((r) => selectedIds.has(r.c.id)).length
  const selectedHere = items.reduce((total, row) => total + Number(selectedIds.has(row.c.id)), 0)
  const pageChecked = checked > 0 && checked === visible.length
  const headerCheck = (
    <input
      className="bc-check"
      type="checkbox"
      aria-label="Select all cards on this page"
      checked={pageChecked}
      disabled={!visible.length}
      ref={(el) => {
        if (el) el.indeterminate = checked > 0 && !pageChecked
      }}
      onChange={() => toggleList(visible, !pageChecked)}
    />
  )

  function toggleList(list: Item[], yes: boolean) {
    const next = new Set(selected)
    for (const entry of list) yes ? next.add(entry.c.id) : next.delete(entry.c.id)
    edit('')
    select([...next])
  }
  function pick(row: Item, e: MouseEvent, toggle = false) {
    const id = row.c.id
    if (e.shiftKey && anchor.current) {
      const a = rows.findIndex((r) => r.c.id === anchor.current)
      const b = rows.indexOf(row)
      if (a >= 0 && b >= 0) {
        toggleList(rows.slice(Math.min(a, b), Math.max(a, b) + 1), true)
        return
      }
    }
    anchor.current = id
    if (toggle || e.metaKey || e.ctrlKey) toggleList([row], !selectedIds.has(id))
    else {
      edit('')
      select([id])
    }
  }
  function checkbox(row: Item) {
    return (
      <input
        className="bc-check"
        type="checkbox"
        checked={selectedIds.has(row.c.id)}
        readOnly
        aria-label={'Select ' + row.title}
        onClick={(e) => {
          e.stopPropagation()
          pick(row, e, true)
        }}
      />
    )
  }
  function inspect(row: Item, e: MouseEvent) {
    e.stopPropagation()
    if (e.ctrlKey || e.metaKey || e.shiftKey) return pick(row, e)
    edit(row.c.id)
  }
  function sort(by: Order) {
    setDescending(by === order && by !== 'board' ? !descending : false)
    setOrder(by)
    setPage(0)
  }
  function heading(by: Order, text: string) {
    const active = order === by
    return (
      <th
        scope="col"
        className={'bc-' + by}
        aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}
      >
        <button onClick={() => sort(by)}>
          {text}
          {active && (descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
        </button>
      </th>
    )
  }
  function dragTarget(e: DragEvent<HTMLTableRowElement>) {
    const bounds = e.currentTarget.getBoundingClientRect()
    return e.clientY > bounds.top + bounds.height / 2
  }
  function move(source: string, before: string) {
    if (manual && source && source !== before) reorder(source, before)
    dragging.current = ''
    setDrop(undefined)
  }

  function tableRow(row: Item) {
    const { c, title, summary, group, index } = row
    const active = selectedIds.has(c.id),
      movable = manual && !c.locked
    const Icon = icons[c.kind]
    const mark = drop?.id === c.id ? (drop.after ? 'bc-below' : 'bc-above') : ''
    return (
      <tr
        key={c.id}
        className={(active ? 'bc-active ' : '') + mark}
        onClick={(e) => pick(row, e)}
        onDragOver={(e) => {
          if (!dragging.current || !manual) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          const after = dragTarget(e)
          if (drop?.id !== c.id || drop.after !== after) setDrop({ id: c.id, after })
        }}
        onDrop={(e) => {
          if (!dragging.current || !manual) return
          e.preventDefault()
          e.stopPropagation()
          move(dragging.current, dragTarget(e) ? rows[index + 1]?.c.id || '' : c.id)
        }}
      >
        <td className="bc-checkcol">
          <div>
            {movable ? (
              <button
                type="button"
                draggable
                className="bc-grip"
                title="Drag to reorder or use the arrow keys"
                aria-label={'Move ' + title}
                aria-keyshortcuts="ArrowUp ArrowDown"
                onClick={(e) => e.stopPropagation()}
                onDragStart={(e) => {
                  e.stopPropagation()
                  dragging.current = c.id
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('application/x-blankspace-card', c.id)
                }}
                onDragEnd={() => {
                  dragging.current = ''
                  setDrop(undefined)
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  e.stopPropagation()
                  if (e.key === 'ArrowUp' && index > 0) move(c.id, rows[index - 1].c.id)
                  if (e.key === 'ArrowDown' && index < rows.length - 1)
                    move(c.id, rows[index + 2]?.c.id || '')
                }}
              >
                <GripVertical size={16} />
              </button>
            ) : (
              <span
                className="bc-grip"
                title={c.locked ? 'Locked' : 'Clear filters and choose Board order to move cards'}
              >
                {c.locked && <LockKeyhole size={13} />}
              </span>
            )}
            {checkbox(row)}
          </div>
        </td>
        <td className="bc-title">
          <div className="bc-cell">
            {hasPhoto(c) ? (
              <button
                className="bc-thumb"
                aria-label={'Preview ' + title}
                onClick={(e) => {
                  e.stopPropagation()
                  open(c.id)
                }}
              >
                <Photo c={c} />
              </button>
            ) : c.kind === 'task' ? (
              <button
                className="bc-task"
                disabled={c.locked}
                title={c.done ? 'Reopen task' : 'Complete task'}
                onClick={(e) => {
                  e.stopPropagation()
                  change(c.id, {
                    done: !c.done,
                    body: c.body.replace(/^\[[ xX]\]/gm, c.done ? '[ ]' : '[x]'),
                  })
                }}
              >
                {c.done ? <CheckCircle2 size={19} /> : <Circle size={19} />}
              </button>
            ) : (
              <span className="bc-chip" style={c.color ? { backgroundColor: c.color + '55' } : undefined}>
                <Icon size={17} />
              </span>
            )}
            <div className="bc-copy">
              <button className="bc-cardname" onClick={(e) => inspect(row, e)} title={title}>
                {bilingual && !c.title ? row.kind : title}
              </button>
              {bilingual && time(c) && <time className="quote-time">{time(c)}</time>}
              {bilingual
                ? row.host && <span title={row.host}>{row.host}</span>
                : summary && <span title={summary}>{summary}</span>}
              <small>
                {[row.kind, group, time(c), row.speaker, c.tags?.join(', ')].filter(Boolean).join(' · ')}
              </small>
            </div>
          </div>
        </td>
        {bilingual && (
          <>
            <td className="bc-language" dir="auto">
              {c.body.trim() ? c.body : <span aria-label="No original text">—</span>}
            </td>
            <td className="bc-language bc-translation" dir="auto">
              {c.translation?.trim() ? c.translation : <span aria-label="No translation">—</span>}
            </td>
          </>
        )}
        <td className="bc-kind">
          <span>{row.kind}</span>
        </td>
        {hasGroup && (
          <td className="bc-group" title={group}>
            {group || '—'}
          </td>
        )}
        {hasSpeaker && (
          <td className="bc-speaker" title={row.speaker}>
            {row.speaker || '—'}
          </td>
        )}
        {hasTime && <td className="bc-start">{time(c) || '—'}</td>}
        {hasTags && (
          <td className="bc-tags" title={c.tags?.join(', ')}>
            {c.tags?.length ? (
              <>
                <span>{c.tags[0]}</span>
                {c.tags.length > 1 && <small>+{c.tags.length - 1}</small>}
              </>
            ) : (
              '—'
            )}
          </td>
        )}
        <td className="bc-actions">
          <div>
            {sourceLink(row)}
            <button title="Card details" aria-label={'Edit ' + title} onClick={(e) => inspect(row, e)}>
              <Pencil size={15} />
            </button>
          </div>
        </td>
      </tr>
    )
  }

  function sourceLink(row: Item) {
    if (row.url)
      return (
        <a
          title={'Open ' + row.host}
          aria-label={'Open ' + row.host}
          onClick={(e) => e.stopPropagation()}
          href={row.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={15} />
        </a>
      )
    if (!mood && hasPreview(row.c))
      return (
        <button
          title="Open media"
          onClick={(e) => {
            e.stopPropagation()
            open(row.c.id)
          }}
        >
          <Maximize2 size={15} />
        </button>
      )
  }
  function tile(row: Item) {
    const { c, title, summary } = row
    const Icon = icons[c.kind]
    const shotInfo =
      c.kind === 'shot' && !hasPreview(c)
        ? [
            typeof c.meta?.duration === 'number' && c.meta.duration + ' s',
            typeof c.meta?.width === 'number' &&
              typeof c.meta?.height === 'number' &&
              c.meta.width + ' × ' + c.meta.height,
          ]
            .filter(Boolean)
            .join(' · ')
        : undefined
    const subtitle = shotInfo ?? summary
    return (
      <article
        key={c.id}
        className={'bc-tile' + (selectedIds.has(c.id) ? ' bc-active' : '')}
        onClick={(e) => pick(row, e, true)}
      >
        <div className="bc-frame">
          <Thumbnail item={row} open={open} />
          <div className="bc-selecttile">{checkbox(row)}</div>
          <span className="bc-badge">
            <Icon size={13} />
            {row.kind}
            {c.locked && <LockKeyhole size={12} />}
          </span>
        </div>
        <div className="bc-tilefoot">
          <div className="bc-copy">
            <button className="bc-cardname" onClick={(e) => inspect(row, e)} title={title}>
              {title}
            </button>
            {subtitle && !c.meta?.palette && <span title={subtitle}>{subtitle}</span>}
          </div>
          <div className="bc-actions">
            {sourceLink(row)}
            <button title="Card details" aria-label={'Edit ' + title} onClick={(e) => inspect(row, e)}>
              <Pencil size={15} />
            </button>
          </div>
        </div>
      </article>
    )
  }

  const noVisuals = filter === 'visual' && !search
  const Empty = !items.length ? (mood ? Images : Table2) : SearchX
  const PageIcon = mood ? Images : Table2
  const orders = (Object.keys(orderLabels) as Order[]).filter(
    (k) => (k !== 'group' || hasGroup) && (k !== 'start' || hasTime) && (k !== 'speaker' || hasSpeaker),
  )
  return (
    <section
      className={'bc-collection ' + (mood ? 'bc-mood' : 'bc-table')}
      aria-label={mood ? 'Mood board' : 'Table'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).closest('button,a')) e.stopPropagation()
        if (
          (e.ctrlKey || e.metaKey) &&
          e.key.toLowerCase() === 'a' &&
          !(e.target as HTMLElement).closest('input[type=search],select')
        ) {
          e.preventDefault()
          e.stopPropagation()
          toggleList(rows, true)
        }
      }}
    >
      <div className="bc-toolbar">
        <div className="bc-heading">
          <PageIcon size={20} />
          <h2>{mood ? 'Mood board' : 'Table'}</h2>
          <span aria-live="polite">{cardCount(rows.length)}</span>
          {selectedHere > 0 && (
            <button title="Clear selection" className="bc-count" onClick={() => toggleList(items, false)}>
              {selectedHere} selected
              <X size={13} />
            </button>
          )}
        </div>
        <div className="bc-tools">
          <label className="bc-find">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search cards"
              aria-label="Search cards"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <label className="bc-select">
            <ListFilter size={16} />
            <select
              value={filter}
              aria-label="Filter by type"
              onChange={(e) => {
                setFilter(e.target.value as Filter)
                setPage(0)
              }}
            >
              {mood && <option value="visual">Visuals</option>}
              <option value="all">{mood ? 'All cards' : 'All types'}</option>
              {kinds
                .filter((k) => types.has(k) || filter === k)
                .map((k) => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <div className="bc-order">
            <label className="bc-select">
              <ArrowUpDown size={15} />
              <select value={order} aria-label="Sort by" onChange={(e) => sort(e.target.value as Order)}>
                {orders.map((o) => (
                  <option key={o} value={o}>
                    {orderLabels[o]}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            {order !== 'board' && (
              <button title={descending ? 'Sort ascending' : 'Sort descending'} onClick={() => sort(order)}>
                {descending ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
              </button>
            )}
          </div>
        </div>
      </div>
      {!rows.length ? (
        <div className="bc-empty">
          <Empty size={30} strokeWidth={1.5} />
          <h3>{!items.length ? 'No cards yet' : noVisuals ? 'No visuals yet' : 'No matching cards'}</h3>
          <p>
            {!items.length
              ? 'Add a card on the canvas or import a project to get started.'
              : noVisuals
                ? 'Add images, references or shots on the canvas. A shot can start with a written prompt.'
                : 'Try another search or choose a different card type.'}
          </p>
          {!!items.length && (
            <button
              onClick={() => {
                setQuery('')
                setFilter('all')
                setPage(0)
              }}
            >
              Show all cards
            </button>
          )}
        </div>
      ) : (
        <div ref={scroll} className="bc-scroll" tabIndex={bilingual ? 0 : undefined}>
          {mood ? (
            <div className="bc-gallery">
              {sections.map((group) => (
                <section key={group[0].groupId}>
                  {(group[0].group || sections.length > 1) && (
                    <h3>
                      {group[0].group || 'Ungrouped'}
                      <span>{group.length}</span>
                    </h3>
                  )}
                  <div
                    className={
                      'bc-grid' + (group.length === 4 && group[0].c.meta?.cover ? ' bc-featured' : '')
                    }
                  >
                    {group.map(tile)}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <table aria-label="Board cards" className={bilingual ? 'bc-bilingual' : undefined}>
              <thead>
                <tr>
                  <th className="bc-checkcol">
                    <div>{headerCheck}</div>
                  </th>
                  {heading('title', 'Card')}
                  {bilingual && (
                    <>
                      <th scope="col" className="bc-language">
                        Original
                      </th>
                      <th scope="col" className="bc-language bc-translation">
                        Translation
                      </th>
                    </>
                  )}
                  {heading('kind', 'Type')}
                  {hasGroup && heading('group', 'Group')}
                  {hasSpeaker && heading('speaker', 'Speaker')}
                  {hasTime && heading('start', 'Timecode')}
                  {hasTags && (
                    <th className="bc-tags" scope="col">
                      Tags
                    </th>
                  )}
                  <th className="bc-actions" scope="col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>{visible.map(tableRow)}</tbody>
            </table>
          )}
        </div>
      )}
      {!!rows.length && (pages > 1 || mood) && (
        <footer className="bc-pager">
          {mood && (
            <label>
              {headerCheck}
              {pages > 1 ? 'Select page' : 'Select all'}
            </label>
          )}
          {pages > 1 && pageChecked && rows.some((r) => !selectedIds.has(r.c.id)) && (
            <button className="bc-selectall" onClick={() => toggleList(rows, true)}>
              Select all {rows.length}
            </button>
          )}
          {pages > 1 && (
            <div>
              <span>
                {start + 1}–{start + visible.length} of {rows.length.toLocaleString()}
              </span>
              <button
                aria-label="Previous page"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Next page"
                disabled={current + 1 >= pages}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </footer>
      )}
    </section>
  )
}
