import { TimelineEditor } from './Timeline.tsx'
import { NodeFields } from './NodeFields'
import { NoteEditor, ReadSource } from './Notes'
import { GroupFields, Membership } from './GroupFields'
import { isFrame } from './groups'
import {
  X,
  Link2,
  Copy,
  Trash2,
  Lock,
  Unlock,
  Plus,
  ExternalLink,
  Paperclip,
  Maximize2,
} from 'lucide-react'
import { branch, kinds, titleOf, web, time, type Card, type Board, type Kind, type Edge } from './model'
import { label, Photo, icons } from './Cards'
export const tones = ['#ffffff', '#fff3bb', '#ffdeda', '#eae4ff', '#dceefa', '#ddf5df', '#f2ede5']
export function Inspector({
  c,
  b,
  close,
  action,
  change,
  attach,
  open,
  edge,
  parent,
}: {
  c: Card
  b: Board
  close: () => void
  action: (k: string, id: string) => void
  change: (p: Partial<Card>, field?: string) => void
  attach: () => void
  open: () => void
  edge: (v: Edge) => void
  parent: (id: string) => void
}) {
  const blocked = branch(b.cards, [c.id]),
    links = b.edges.filter((e) => e.from === c.id || e.to === c.id),
    Icon = icons[c.kind],
    meta = c.meta || {}
  return (
    <aside
      className={'inspector panel inspector-' + c.kind}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <div className="panelTitle">
        <Icon size={18} />
        <b>{label(c.kind)}</b>
        <div className="stretch" />
        <button
          onClick={() => action(c.locked ? 'Unlock' : 'Lock', c.id)}
          title={c.locked ? 'Unlock' : 'Lock'}
        >
          {c.locked ? <Lock /> : <Unlock />}
        </button>
        <button onClick={close} aria-label="Close inspector">
          <X />
        </button>
      </div>
      <div className="inscroll">
        {c.mediaType && (
          <button className="mediaBar" onClick={open}>
            {c.mediaType === 'image' ? (
              <Photo c={c} />
            ) : (
              <>
                <Maximize2 /> Open {c.mediaType}
              </>
            )}
          </button>
        )}
        {typeof meta.credit === 'string' && <small>{meta.credit}</small>}
        {time(c) && (
          <p className="time">
            {String(meta.assetName || 'Source')} · {time(c)}
          </p>
        )}
        <fieldset disabled={c.locked}>
          <label>
            Title
            <input
              autoFocus={!c.title}
              value={c.title}
              placeholder="Untitled"
              onChange={(e) => change({ title: e.target.value }, 'title')}
            />
          </label>

          {c.kind === 'timeline' ? (
            <TimelineEditor c={c} b={b} change={change} action={action} />
          ) : isFrame(c) ? (
            <GroupFields c={c} b={b} change={change} action={action} />
          ) : c.kind === 'note' ? (
            <NoteEditor c={c} change={change} />
          ) : (
            <NodeFields key={c.kind} c={c} b={b} change={change} action={action} />
          )}
          {['source', 'reference'].includes(c.kind) && <ReadSource c={c} change={change} />}
          {['source', 'reference', 'story', 'quote', 'note'].includes(c.kind) && c.body.trim() && (
            <button className="control" onClick={() => action('Summarise', c.id)}>
              Summarise in workflow
            </button>
          )}
          {Array.isArray(meta.cues) && !!meta.cues.length && (
            <details>
              <summary>Original cues</summary>
              {meta.cues.map((a: any, i) => (
                <p key={i}>
                  {String(a?.start)}s · {String(a?.text || '')}
                </p>
              ))}
            </details>
          )}
          <label>
            Link
            <div className="inline">
              <input
                value={c.url || ''}
                placeholder="https://"
                onChange={(e) => change({ url: e.target.value }, 'url')}
              />
              {web(c.url) && (
                <a href={web(c.url)} target="_blank" rel="noreferrer" title="Open source">
                  <ExternalLink size={18} />
                </a>
              )}
            </div>
          </label>
          <button className="control" onClick={attach}>
            <Paperclip />
            {c.assetId ? 'Replace media' : 'Attach media'}
          </button>
          <Membership c={c} b={b} action={action} />
          <div className="fields">
            <label>
              Type
              <select value={c.kind} onChange={(e) => change({ kind: e.target.value as Kind })}>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Map parent
              <select value={c.parentId || ''} onChange={(e) => parent(e.target.value)}>
                <option value="">None</option>
                {b.cards
                  .filter((n) => !blocked.has(n.id))
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {titleOf(n).slice(0, 48)}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <label>
            Tags
            <input
              key={c.id}
              placeholder="Separate with commas"
              defaultValue={c.tags?.join(', ')}
              onBlur={(e) =>
                change({
                  tags: e.target.value
                    .split(/[,，]/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </label>
          <div className="tones">
            {tones.map((t) => (
              <button
                style={{ background: t }}
                key={t}
                aria-label={'Colour ' + t}
                className={c.color === t ? 'on' : ''}
                onClick={() => change({ color: t, meta: { ...meta, textColor: '#252532' } })}
              />
            ))}
          </div>
        </fieldset>
        <h4>Connections</h4>
        {links.map((e) => (
          <button className="linkRow" key={e.id} onClick={() => edge(e)}>
            <Link2 size={15} />
            <span>
              {e.label ? e.label + ' · ' : ''}
              {b.cards.find((n) => n.id === (e.from === c.id ? e.to : e.from))?.title || 'Untitled'}
            </span>
          </button>
        ))}
        <div className="inline">
          <button className="control" onClick={() => action('Connect', c.id)}>
            <Link2 /> Connect
          </button>
          <button className="control" onClick={() => action('Add child', c.id)}>
            <Plus /> Child
          </button>
        </div>
      </div>
      <div className="panelFoot">
        <button className="control" onClick={() => action('Duplicate', c.id)}>
          <Copy />
          Duplicate
        </button>
        <button className="dangerText" disabled={c.locked} onClick={() => action('Delete', c.id)}>
          <Trash2 />
          Delete
        </button>
        <button className="primary" onClick={close}>
          Done
        </button>
      </div>
    </aside>
  )
}
