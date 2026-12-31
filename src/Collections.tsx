import {Plot} from './Creative'
import {linked as creativeLinks} from './creative'
import { appearanceProps } from './cardStyle'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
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
  Eye,
  EyeOff,
  Grid2X2,
  Grid3X3,
  GripVertical,
  Images,
  ListFilter,
  LockKeyhole,
  Pencil,
  Plus,
  Search,
  SearchX,
  Table2,
  Upload,
  X,
} from 'lucide-react'
import { type Card, kinds, time, titleOf, web } from './model'
import { icons, label } from './Cards'
import { timelineSummary } from './timeline'
import { nodeSummary, text, withMeta } from './nodes'
import { AssetPreview } from './AssetPreview'
import { isLocked } from './groups'
import { hasAsset, assetSummary } from './assets'
import {
  collectionKey,
  filterLabels,
  matchesFilter,
  moveInCollection,
  orderedIds,
  orderLabels,
  paletteColors,
  preferences,
  revealFilter,
  type Category,
  type Collection,
  type Filter,
  type Order,
  type Preferences,
} from './collectionState'
import './collections.css'

type Props = {
  edges:import('./model').Edge[];boardId: string
  view: Collection
  cards: Card[]
  all: Card[]
  locks: Map<string, Card>
  selected: string[]
  select: (ids: string[]) => void
  edit: (id: string) => void
  change: (id: string, patch: Partial<Card>) => void
  open: (id: string, ids?: string[]) => void
  upload: () => void
  add: () => void
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const categories: Record<Collection, Category[]> = {
  table: ['all', 'assets', 'image', 'video', 'pdf', 'audio'],
  mood: ['visual', 'image', 'video', 'pdf', 'palette', 'audio', 'assets', 'all'],
}
const rightsOptions = ['To check', 'Cleared', 'Restricted', 'Do not use']

function details(c: Card, byId: Map<string, Card>) {
  const parent = (c.groupId && byId.get(c.groupId)) || (c.parentId && byId.get(c.parentId))
  const group = parent ? titleOf(parent) : text(c, 'sceneName')
  const url = c.url ? web(c.url) : ''
  const host = url ? new URL(url).hostname.replace(/^www\./i, '') : ''
  const title = titleOf(c)
  const extra = c.kind === 'timeline' ? timelineSummary(c) : nodeSummary(c)
  const summary = (c.title ? c.body : c.body.slice(title.length)).trim() || extra || c.translation || host
  return {
    c,
    title,
    summary,
    extra,
    url,
    host,
    group,
    kind: label(c.kind),
    speaker: c.speaker || '',
    file: assetSummary(c),
    credit: text(c, 'credit'),
    rights: text(c, 'rights'),
  }
}
type Item = ReturnType<typeof details>

function load(key: string, view: Collection) {
  try {
    return preferences(view, JSON.parse(localStorage.getItem(key) || '{}'))
  } catch {
    return preferences(view)
  }
}

export function Collections(props: Props) {
  return <CollectionView key={collectionKey(props.boardId, props.view)} {...props} />
}

function CollectionView({edges,
  boardId,
  view,
  cards,
  all,
  locks,
  selected,
  select,
  edit,
  change,
  open,
  add,
  upload,
}: Props) {
  const mood = view === 'mood'
  const name = mood ? 'Mood board' : 'Table'
  const pageSize = mood ? 48 : 80
  const storageKey = collectionKey(boardId, view)
  const [prefs, setPrefs] = useState(() => load(storageKey, view))
  const { filter, order, descending, compact } = prefs
  const [restore, setRestore] = useState<{ query: string; page: number } | null>(null)
  const { query, page } = restore || prefs
  const search = query.trim().toLocaleLowerCase()
  const [drop, setDrop] = useState<{ id: string; after: boolean }>()
  const dragging = useRef('')
  const anchor = useRef('')
  const scroll = useRef<HTMLDivElement>(null)
  const previous = useRef(all)
  const reveal = useRef('')
  const selectedIds = useMemo(() => new Set(selected), [selected])
  const hidden = useMemo(() => new Set(prefs.hidden), [prefs.hidden])
  const sequence = useMemo(() => orderedIds(all, prefs.manual), [all, prefs.manual])
  const items = useMemo(() => {
    const byId = new Map(all.map((c) => [c.id, c]))
    const scope = new Set(cards.map((c) => c.id))
    return sequence.filter((id) => scope.has(id)).map((id) => details(byId.get(id)!, byId))
  }, [cards, all, sequence])
  const hiddenCount = items.filter((i) => hidden.has(i.c.id)).length
  const manual = order === 'manual' && !restore
  const types = new Set(cards.map((c) => c.kind))
  const rows = useMemo(() => {
    const result = items.filter(({ c, title, kind, group, url, file, extra, credit, rights }) => {
      if (restore ? !hidden.has(c.id) : hidden.has(c.id) || !matchesFilter(c, filter)) return false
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
        file,
        credit,
        rights,
        c.meta?.licence,
        c.meta?.assetName,
        c.meta?.creator,
        extra,
      ].some((s) => typeof s === 'string' && s.toLocaleLowerCase().includes(search))
    })
    if (order !== 'manual')
      result.sort((a, b) => {
        const x = order === 'start' ? a.c.start : a[order]
        const y = order === 'start' ? b.c.start : b[order]
        if (x == null || x === '') return y == null || y === '' ? 0 : 1
        if (y == null || y === '') return -1
        const diff =
          typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
        return descending ? -diff : diff
      })
    return result
  }, [items, hidden, !!restore, filter, search, order, descending])
  const playable = useMemo(() => rows.filter((r) => hasAsset(r.c)).map((r) => r.c.id), [rows])
  const hasGroup = rows.some((i) => i.group)
  const hasTime = rows.some((i) => i.c.start != null)
  const hasSpeaker = rows.some((i) => i.speaker)
  const hasTags = rows.some((i) => i.c.tags?.length)
  const hasFiles = !!playable.length
  const bilingual = !mood && rows.some((i) => i.c.translation?.trim())
  const pages = Math.ceil(rows.length / pageSize)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * pageSize
  const visible = rows.slice(start, start + pageSize)
  const checked = visible.filter((r) => selectedIds.has(r.c.id)).length
  const pageChecked = checked > 0 && checked === visible.length
  const locked = (c: Card) => isLocked(c, locks)
  const update = (patch: Partial<Preferences>) => setPrefs((prev) => ({ ...prev, ...patch }))
  const setPage = (page: number) => (restore ? setRestore({ ...restore, page }) : update({ page }))

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs))
    } catch {
      /* Keep view changes in memory when browser storage is unavailable. */
    }
  }, [storageKey, prefs])

  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
    anchor.current = ''
  }, [current, search, filter, !!restore, order, descending])

  // A new, selected upload may be outside the current search or page. Reveal it without
  // resetting a saved filter just because someone reopened the board.
  useLayoutEffect(() => {
    if (restore && !hiddenCount) setRestore(null)
    if (previous.current !== all) {
      const prior = previous.current
      previous.current = all
      if (selected.length) {
        const old = new Set(prior.map((c) => c.id))
        const added = cards.filter((c) => selectedIds.has(c.id) && !old.has(c.id))
        if (added.length) {
          reveal.current = added[0].id
          const matching = new Set(rows.map((r) => r.c.id))
          if (restore || added.some((c) => !matching.has(c.id))) {
            setRestore(null)
            update({
              filter: revealFilter(view, filter, added),
              query: '',
              page: 0,
              hidden: prefs.hidden.filter((id) => !selectedIds.has(id)),
            })
            return
          }
        }
      }
    }
    if (reveal.current) {
      const index = rows.findIndex((r) => r.c.id === reveal.current)
      if (index >= 0 && Math.floor(index / pageSize) !== current) {
        setPage(Math.floor(index / pageSize))
        return
      }
      scroll.current?.querySelectorAll<HTMLElement>('[data-collection-id]').forEach((el) => {
        if (el.dataset.collectionId === reveal.current)
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      })
      reveal.current = ''
    }
    if (selected.length) {
      const eligible = new Set(restore ? [] : rows.map((r) => r.c.id))
      const next = selected.filter((id) => eligible.has(id))
      if (next.length !== selected.length) select(next)
    }
  }, [all, cards, rows, current, selected, restore, hiddenCount])

  function clearSelection() {
    anchor.current = ''
    edit('')
    if (selected.length) select([])
  }
  function chooseFilter(filter: Filter) {
    clearSelection()
    setRestore(null)
    update({ filter, page: 0 })
  }
  function hide(ids: string[], yes: boolean) {
    const next = new Set(hidden)
    for (const id of ids) yes ? next.add(id) : next.delete(id)
    clearSelection()
    update({ hidden: [...next] })
  }
  function toggleList(list: Item[], yes: boolean) {
    if (restore) return
    const next = new Set(selected)
    for (const entry of list) yes ? next.add(entry.c.id) : next.delete(entry.c.id)
    edit('')
    select([...next])
  }
  function pick(row: Item, e: MouseEvent, toggle = false) {
    if (restore) return
    const id = row.c.id
    if (e.shiftKey && anchor.current) {
      const a = rows.findIndex((r) => r.c.id === anchor.current)
      const b = rows.indexOf(row)
      if (a >= 0 && b >= 0) return toggleList(rows.slice(Math.min(a, b), Math.max(a, b) + 1), true)
    }
    anchor.current = id
    if (toggle || e.metaKey || e.ctrlKey) toggleList([row], !selectedIds.has(id))
    else {
      edit('')
      select([id])
    }
  }
  function checkbox(row: Item) {
    if (restore) return null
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
  const headerCheck = !restore && (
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
  function inspect(row: Item, e: MouseEvent) {
    e.stopPropagation()
    if (e.ctrlKey || e.metaKey || e.shiftKey) return pick(row, e)
    edit(row.c.id)
  }
  function sort(by: Order) {
    update({ order: by, descending: by === order && by !== 'manual' && !descending, page: 0 })
    if (restore) setRestore({ ...restore, page: 0 })
  }
  function heading(by: Order, title: string) {
    const active = order === by
    return (
      <th
        scope="col"
        className={'bc-' + by}
        aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}
      >
        <button onClick={() => sort(by)}>
          {title}
          {active && (descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
        </button>
      </th>
    )
  }

  function endDrag() {
    dragging.current = ''
    setDrop(undefined)
  }
  function move(source: string, target: string, after: boolean) {
    endDrag()
    if (!manual) return
    const movable = rows.filter((r) => !locked(r.c)).map((r) => r.c.id)
    const next = moveInCollection(sequence, movable, source, target, after)
    if (next !== sequence) {
      reveal.current = source
      update({ manual: next })
    }
  }
  function dragTarget(el: HTMLElement, e: DragEvent | PointerEvent) {
    const rect = el.getBoundingClientRect()
    const id = el.dataset.collectionId!
    const ratio = mood ? (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height
    // The middle of a neighbour should move it past the source in either direction.
    const after =
      Math.abs(ratio - 0.5) < 0.1 ? sequence.indexOf(dragging.current) < sequence.indexOf(id) : ratio > 0.5
    return { id, after }
  }
  function targetProps(c: Card) {
    const allowed = manual && !locked(c)
    return {
      'data-collection-id': c.id,
      'data-movable': allowed || undefined,
      onDragOver(e: DragEvent<HTMLElement>) {
        if (!dragging.current || !allowed) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        const next = dragTarget(e.currentTarget, e)
        if (next.id !== drop?.id || next.after !== drop.after) setDrop(next)
      },
      onDrop(e: DragEvent<HTMLElement>) {
        if (!dragging.current || !allowed) return
        e.preventDefault()
        e.stopPropagation()
        move(dragging.current, c.id, dragTarget(e.currentTarget, e).after)
      },
    }
  }
  function touchTarget(e: PointerEvent) {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-movable]')
    return el && scroll.current?.contains(el) ? dragTarget(el, e) : undefined
  }
  function grip({ c, title }: Item) {
    if (locked(c))
      return (
        <span className="bc-grip" title={locks.has(c.id) ? 'Locked by group' : 'Locked'}>
          <LockKeyhole size={13} />
        </span>
      )
    if (!manual) return mood ? null : <span className="bc-grip" title="Choose Manual order to move cards" />
    return (
      <button
        type="button"
        draggable
        className="bc-grip"
        title="Drag or use arrow keys to reorder this view"
        aria-label={'Move ' + title}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        onClick={(e) => e.stopPropagation()}
        onDragStart={(e) => {
          e.stopPropagation()
          dragging.current = c.id
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('application/x-blankspace-card', c.id)
        }}
        onDragEnd={endDrag}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' || !e.isPrimary) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = c.id
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) setDrop(touchTarget(e))
        }}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const next = touchTarget(e)
          if (next) move(c.id, next.id, next.after)
          else endDrag()
        }}
        onPointerCancel={(e) => {
          if (e.pointerType !== 'mouse') endDrag()
        }}
        onKeyDown={(e) => {
          if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          const after = e.key === 'ArrowDown' || e.key === 'ArrowRight'
          const movable = rows.filter((r) => !locked(r.c))
          const target = movable[movable.findIndex((r) => r.c.id === c.id) + (after ? 1 : -1)]
          if (target) move(c.id, target.c.id, after)
        }}
      >
        <GripVertical size={16} />
      </button>
    )
  }
  function stateClass(c: Card) {
    return (
      (selectedIds.has(c.id) ? ' bc-active' : '') +
      (drop?.id === c.id ? (drop.after ? ' bc-below' : ' bc-above') : '')
    )
  }
  function visibility(row: Item) {
    const Action = restore ? Eye : EyeOff
    const hint = restore ? 'Restore to ' + name : 'Hide from ' + name + ' only'
    return (
      <button
        title={hint}
        aria-label={hint + ' · ' + row.title}
        onClick={(e) => {
          e.stopPropagation()
          hide([row.c.id], !restore)
        }}
      >
        <Action size={15} />
      </button>
    )
  }
  function actions(row: Item) {
    return (
      <>
        {row.url && (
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
        )}
        <button title="Card details" aria-label={'Edit ' + row.title} onClick={(e) => inspect(row, e)}>
          <Pencil size={15} />
        </button>
        {!mood && visibility(row)}
      </>
    )
  }
  function preview(row: Item) {
    const { c } = row
    if (mood&&c.kind==='chart')return <div className='plotPreview'><Plot c={c} inputs={creativeLinks(c,{cards:all,edges})}/></div>
    if (hasAsset(c))
      return (
        <div className={mood ? 'bc-media' : 'bc-thumb'} onClick={(e) => e.stopPropagation()}>
          <AssetPreview c={c} variant={mood ? 'gallery' : 'row'} open={() => open(c.id, playable)} />
        </div>
      )
    const colors = paletteColors(c)
    if (colors.length)
      return (
        <div className="bc-swatches" aria-label="Colour palette">
          {colors.map((color, i) => (
            <div style={{ backgroundColor: color }} title={color} key={i} />
          ))}
        </div>
      )
    if (!mood && c.kind === 'task')
      return (
        <button
          className="bc-task"
          disabled={c.locked}
          title={c.done ? 'Reopen task' : 'Complete task'}
          onClick={(e) => {
            e.stopPropagation()
            change(c.id, { done: !c.done, body: c.body.replace(/^\[[ xX]\]/gm, c.done ? '[ ]' : '[x]') })
          }}
        >
          {c.done ? <CheckCircle2 size={19} /> : <Circle size={19} />}
        </button>
      )
    const Icon = icons[c.kind]
    if (!mood)
      return (
        <span className="bc-chip">
          <Icon size={17} />
        </span>
      )
    return (
      <div className="bc-placeholder">
        {c.body.trim() ? <p dir="auto">{c.body}</p> : <Icon size={28} strokeWidth={1.5} />}
        {row.host && <span>{row.host}</span>}
      </div>
    )
  }
  function rightsEditor({ c, title, credit, rights }: Item) {
    if (!hasAsset(c)) return null
    return (
      <div className="bc-rights-editor" onClick={(e) => e.stopPropagation()}>
        <input
          key={credit}
          defaultValue={credit}
          disabled={c.locked}
          aria-label={'Credit for ' + title}
          title={credit || 'Creator or provider'}
          placeholder="Add credit"
          onBlur={(e) => {
            const next = e.currentTarget.value.trim()
            if (!c.locked && next !== credit) change(c.id, withMeta(c, { credit: next }))
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape') e.currentTarget.value = credit
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.stopPropagation()
              e.currentTarget.blur()
            }
          }}
        />
        <select
          value={rights}
          aria-label={'Usage rights for ' + title}
          disabled={c.locked}
          title={text(c, 'licence') || 'Usage rights'}
          data-rights={rights}
          onChange={(e) => change(c.id, withMeta(c, { rights: e.target.value }))}
        >
          <option value="">Set rights</option>
          {rights && !rightsOptions.includes(rights) && <option>{rights}</option>}
          {rightsOptions.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
    )
  }
  function tableRow(row: Item) {
    const { c, title, group, summary, file } = row
    const caption = bilingual ? row.host : summary
    return (
      <tr
        key={c.id}
        {...appearanceProps(c)}
        className={stateClass(c)}
        onClick={(e) => pick(row, e)}
        {...targetProps(c)}
      >
        <td className="bc-checkcol">
          <div>
            {grip(row)}
            {checkbox(row)}
          </div>
        </td>
        <td className="bc-title">
          <div className="bc-cell">
            {preview(row)}
            <div className="bc-copy">
              <button className="bc-cardname" onClick={(e) => inspect(row, e)} title={title}>
                {bilingual && !c.title ? row.kind : title}
              </button>
              {file && (
                <span className="bc-file" title={file}>
                  {file}
                </span>
              )}
              {bilingual && time(c) && <time className="quote-time">{time(c)}</time>}
              {caption && <span title={caption}>{caption}</span>}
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
        {hasFiles && <td className="bc-credit">{rightsEditor(row)}</td>}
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
          <div>{actions(row)}</div>
        </td>
      </tr>
    )
  }
  function tile(row: Item) {
    const { c, title, summary, file } = row
    const Icon = icons[c.kind]
    const caption = file || (c.meta?.palette ? '' : summary)
    return (
      <article
        key={c.id}
        className={'bc-tile' + stateClass(c)}
        {...appearanceProps(c)}
        onClick={(e) => pick(row, e, true)}
        {...targetProps(c)}
      >
        <div className="bc-frame">
          {preview(row)}
          {!restore && <div className="bc-selecttile">{checkbox(row)}</div>}
          <div className="bc-tiletools">
            {grip(row)}
            {visibility(row)}
          </div>
        </div>
        <div className="bc-tilefoot">
          <div className="bc-copy">
            <button className="bc-cardname" onClick={(e) => inspect(row, e)} title={title}>
              {title}
            </button>
            <span title={caption || row.kind}>
              <Icon size={12} />
              {caption || row.kind}
            </span>
          </div>
          <div className="bc-actions">{actions(row)}</div>
        </div>
      </article>
    )
  }

  const Empty = !items.length ? (mood ? Images : Table2) : SearchX
  const noVisuals = !restore && filter === 'visual' && !search
  const PageIcon = mood ? Images : Table2
  const Density = compact ? Grid2X2 : Grid3X3
  const orders = (Object.keys(orderLabels) as Order[]).filter(
    (k) =>
      k === order ||
      ((k !== 'group' || hasGroup) &&
        (k !== 'start' || hasTime) &&
        (k !== 'speaker' || hasSpeaker) &&
        (!['credit', 'rights'].includes(k) || hasFiles)),
  )
  return (
    <section
      className={'bc-collection ' + (mood ? 'bc-mood' : 'bc-table')}
      aria-label={name}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).closest('button,a')) e.stopPropagation()
        if (
          (e.ctrlKey || e.metaKey) &&
          e.key.toLowerCase() === 'a' &&
          !(e.target as HTMLElement).closest('input:not([type=checkbox]),select')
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
          <h2>{name}</h2>
          <span aria-live="polite">
            {rows.length.toLocaleString()} {rows.length === 1 ? 'card' : 'cards'}
          </span>
        </div>
        <div className="bc-tools">
          <label className="bc-find">
            <Search size={16} />
            <input
              type="search"
              placeholder={restore ? 'Search hidden' : 'Search cards'}
              aria-label="Search cards"
              value={query}
              onChange={(e) => {
                clearSelection()
                const next = { query: e.target.value, page: 0 }
                if (restore) setRestore(next)
                else update(next)
              }}
            />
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
            {order !== 'manual' && (
              <button title={descending ? 'Sort ascending' : 'Sort descending'} onClick={() => sort(order)}>
                {descending ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
              </button>
            )}
          </div>
          {mood && (
            <button
              className="bc-density"
              title={compact ? 'Larger tiles' : 'Smaller tiles'}
              aria-label="Compact grid"
              aria-pressed={compact}
              onClick={() => update({ compact: !compact })}
            >
              <Density size={17} />
            </button>
          )}
        </div>
        <div className="bc-create">
          <button type="button" onClick={add}>
            <Plus size={16} />
            Add
          </button>
          <button type="button" onClick={upload}>
            <Upload size={15} />
            Upload
          </button>
        </div>
      </div>
      <div className="bc-filters">
        <div className="bc-tabs" role="group" aria-label="Filter cards">
          {categories[view].map((id) => (
            <button key={id} aria-pressed={!restore && filter === id} onClick={() => chooseFilter(id)}>
              {filterLabels[id]}
            </button>
          ))}
          <label className="bc-select" data-active={!restore && filter.startsWith('kind:')}>
            <ListFilter size={15} />
            <select
              aria-label="Filter by type"
              value={!restore && filter.startsWith('kind:') ? filter : 'all'}
              onChange={(e) => chooseFilter(e.target.value as Filter)}
            >
              <option value="all">Card type</option>
              {kinds
                .filter((k) => types.has(k) || filter === 'kind:' + k)
                .map((k) => (
                  <option key={k} value={'kind:' + k}>
                    {label(k)}
                  </option>
                ))}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
        {hiddenCount > 0 && (
          <button
            className="bc-hidden"
            aria-pressed={!!restore}
            onClick={() => {
              clearSelection()
              setRestore(restore ? null : { query: '', page: 0 })
            }}
          >
            {restore ? <ChevronLeft size={15} /> : <EyeOff size={15} />}
            {restore ? 'Back' : 'Hidden (' + hiddenCount + ')'}
          </button>
        )}
      </div>
      {(!!selected.length || restore) && (
        <div className="bc-selection">
          {restore ? (
            <>
              <span>Hidden from this {name.toLowerCase()} only</span>
              <button
                onClick={() =>
                  hide(
                    items.filter((i) => hidden.has(i.c.id)).map((i) => i.c.id),
                    false,
                  )
                }
              >
                Restore all
              </button>
            </>
          ) : (
            <>
              <button title="Clear selection" onClick={clearSelection}>
                {selected.length} selected <X size={14} />
              </button>
              <button onClick={() => hide(selected, true)}>
                <EyeOff size={14} /> Hide from {name.toLowerCase()}
              </button>
            </>
          )}
        </div>
      )}
      {!rows.length ? (
        <div className="bc-empty">
          <Empty size={30} strokeWidth={1.5} />
          <h3>{!items.length ? 'No cards yet' : noVisuals ? 'No visuals yet' : 'No matching cards'}</h3>
          <p>
            {!items.length
              ? 'Add a card or upload your first file.'
              : noVisuals
                ? 'Upload images, video or PDFs, or add a colour palette.'
                : 'Try a different search or filter.'}
          </p>
          {!!items.length && (
            <button
              onClick={() => {
                clearSelection()
                setRestore(null)
                update({ query: '', filter: 'all', page: 0 })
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
              <div
                className={
                  'bc-grid' +
                  (compact
                    ? ' bc-compact'
                    : visible.length === 4 && visible[0].c.meta?.cover
                      ? ' bc-featured'
                      : '')
                }
              >
                {visible.map(tile)}
              </div>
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
                  {hasFiles && heading('credit', 'Credit & rights')}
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
      {!!rows.length && (pages > 1 || (mood && !restore)) && (
        <footer className="bc-pager">
          {mood && !restore && (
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
              <button aria-label="Previous page" disabled={!current} onClick={() => setPage(current - 1)}>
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
