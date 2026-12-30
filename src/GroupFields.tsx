import { Other } from './OtherOptions'
import { useMemo, useState } from 'react'
import { ArrowUpRight, Check, Focus, Group, Layers, Minus, Plus, Sparkles, Ungroup } from 'lucide-react'
import { titleOf, type Board, type Card } from './model'
import { captureTargets, isFrame, members, groupLocks, isLocked, lockedByGroup } from './groups'
type Action = (name: string, id: string) => void
export function GroupFields({
  c,
  b,
  action,
  change,
}: {
  c: Card
  b: Board
  action: Action
  change: (p: Partial<Card>, field?: string) => void
}) {
  const [q, set] = useState('')
  const children = b.cards.filter((n) => n.groupId === c.id)
  const locks = useMemo(() => groupLocks(b.cards), [b.cards])
  const blocked = isLocked(c, locks)
  const owner = locks.get(c.id)
  const captured = captureTargets(b.cards, c, locks)
  const unavailable = new Set([c.id])
  let parent = c.groupId
  while (parent && !unavailable.has(parent)) {
    unavailable.add(parent)
    parent = b.cards.find((n) => n.id === parent)?.groupId
  }
  const options = b.cards.filter(
    (n) =>
      !unavailable.has(n.id) &&
      n.groupId !== c.id &&
      [n.title, n.kind, n.body].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  const count = members(b.cards, [c.id]).size - 1
  return (
    <div className="groupFields">
      <div className="frameInfo">
        <Layers size={19} />
        <b>
          {count} {count === 1 ? 'card' : 'cards'} in this group
        </b>
      </div>
      <small>
        {owner
          ? lockedByGroup(owner)
          : c.locked
            ? 'Unlock this group to move it or its members. Cards that were individually locked will stay locked.'
            : 'Touch a free card to add it. Shrink the frame to release cards fully outside it. Cards marked − stay on the canvas. Individually locked members must stay in contact.'}
      </small>
      <div className="wrap">
        <button className="control" onClick={() => action('Fold', c.id)}>
          {c.meta?.folded ? 'Expand' : 'Collapse'}
        </button>
        <button
          className="control"
          disabled={blocked || !children.length}
          onClick={() => action('Fit group', c.id)}
        >
          <Focus />
          Fit to contents
        </button>
        <button className="control" disabled={!count} onClick={() => action('Ask group', c.id)}>
          <Sparkles />
          Ask about group
        </button>
      </div>
      <label>
        Group notes
        <textarea
          rows={2}
          placeholder="Purpose of this group"
          value={c.body}
          onChange={(e) => change({ body: e.target.value }, 'body')}
        />
      </label>
      <div className="inline">
        <h4>Members</h4>
        <div className="stretch" />
        <button className="control" disabled={blocked} onClick={() => action('Add child', c.id)}>
          <Plus size={15} />
          New note
        </button>
      </div>
      {children.length > 0 && (
        <div className="memberList">
          {children.map((n) => (
            <div key={n.id}>
              <button title="Show card" onClick={() => action('Reveal', n.id)}>
                <ArrowUpRight />
                <span>{titleOf(n)}</span>
              </button>
              <button
                title={'Remove ' + titleOf(n) + ' from group'}
                disabled={blocked || isLocked(n, locks)}
                onClick={() => action('Detach', n.id)}
              >
                <Minus />
              </button>
            </div>
          ))}
        </div>
      )}
      {captured.length > 0 && (
        <button className="control" onClick={() => action('Capture', c.id)}>
          <Group />
          Include {captured.length} touching {captured.length === 1 ? 'card' : 'cards'}
        </button>
      )}
      <Other>
        {' '}
        <label>
          Add existing cards
          <input
            type="search"
            value={q}
            placeholder="Filter by title, type or content"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="memberList">
          {options.slice(0, 80).map((n) => (
            <div key={n.id}>
              <button
                disabled={blocked || isLocked(n, locks)}
                onClick={() => action('Join', n.id)}
                title={n.groupId ? 'Move here from another group' : 'Add to group'}
              >
                <Plus />
                <span>{titleOf(n)}</span>
                <small>{n.groupId ? 'Move' : n.kind}</small>
              </button>
            </div>
          ))}
          {!options.length && <small>No more matching cards</small>}
        </div>
        <button className="control" disabled={blocked} onClick={() => action('Ungroup', c.id)}>
          <Ungroup />
          Ungroup and keep cards
        </button>
      </Other>
    </div>
  )
}
export function Membership({ c, b, action }: { c: Card; b: Board; action: Action }) {
  const locks = useMemo(() => groupLocks(b.cards), [b.cards])
  const blocked = members(b.cards, [c.id])
  const choices = b.cards.filter((n) => isFrame(n) && !blocked.has(n.id))
  if (!choices.length) return null
  return (
    <label>
      Canvas group
      <select
        disabled={isLocked(c, locks)}
        value={c.groupId || ''}
        onChange={(e) => action('Move into', e.target.value)}
      >
        <option value="">No group</option>
        {choices.map((g) => (
          <option key={g.id} disabled={isLocked(g, locks)} value={g.id}>
            {titleOf(g)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function GroupHeader({ c, count, action }: { c: Card; count: number; action: Action }) {
  const folded = !!c.meta?.folded
  return (
    <>
      <div className="groupTitle">
        <Layers size={17} />
        <b>{titleOf(c)}</b>
        <span>{count}</span>
        <button
          title={folded ? 'Expand group' : 'Collapse group'}
          disabled={c.locked}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            action('Fold', c.id)
          }}
        >
          {folded ? <Plus /> : <Minus />}
        </button>
      </div>
      {folded ? (
        <small className="foldedLine">{c.body || 'Expand to see cards'}</small>
      ) : (
        !count && (
          <div className="groupHint">
            <Check size={15} />
            {c.locked ? 'Unlock to add or move cards' : 'Move over cards or drag them here'}
          </div>
        )
      )}
    </>
  )
}
