import { linked } from './bridge'
import { OptionsTarget } from './OtherOptions'
import { useState, useEffect } from 'react'
import { linkFields, isMedia, borrowedMedia } from './capture'
import { TimelineEditor } from './Timeline.tsx'
import { chartFromFrame } from './creative'
import { ImageStudio } from './ImageStudio'
import { PaletteEditor, DataEditor } from './Creative'
import { NodeFields } from './NodeFields'
import { NoteEditor, ReadSource } from './Notes'
import { GroupFields, Membership } from './GroupFields'
import { isFrame, lockedByGroup } from './groups'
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
  Palette,
  Maximize2,
} from 'lucide-react'
import { branch, kinds, titleOf, web, time, type Card, type Board, type Kind, type Edge } from './model'
import { label, Photo, icons } from './Cards'
type Write = (p: Partial<Card>, field?: string) => void
function Address({ c, change }: { c: Card; change: Write }) {
  const [value, set] = useState(c.url || '')
  useEffect(() => set(c.url || ''), [c.url])
  const link = web(value),
    media = isMedia(c.kind)
  const label = media ? 'Direct file URL' : c.kind === 'source' ? 'Website URL' : 'Link'
  function save() {
    if (value.trim() && !link) return
    if (link !== (c.url || '')) change(linkFields(c.kind, link, c), 'url')
  }
  return (
    <div className="address">
      <label>
        {label}
        <div className="inline">
          <input
            aria-label={label}
            autoFocus={c.kind === 'source' && !c.url && !c.title}
            value={value}
            inputMode="url"
            placeholder="https://"
            onChange={(e) => set(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          {link && (
            <a href={link} target="_blank" rel="noreferrer" title="Open source">
              <ExternalLink size={18} />
            </a>
          )}
        </div>
      </label>
      {value && !link ? (
        <small role="alert">Use a complete http or https address to save this link.</small>
      ) : (
        media && !c.assetId && <small>Use a direct file link. For a watch page, add a Web link.</small>
      )}
    </div>
  )
}
function Assets({
  c,
  b,
  change,
  attach,
  action,
}: {
  c: Card
  b: Board
  change: Write
  attach: () => void
  action: (k: string, id: string) => void
}) {
  const canReuse = c.kind === 'clip' || c.kind === 'quote'
  const options = canReuse
    ? b.cards.filter(
        (n) =>
          n.id !== c.id &&
          ['video', 'audio'].includes(n.kind) &&
          n.mediaType &&
          (n.assetId || web(n.url)),
      )
    : []
  return (
    <div className="assetLinks">
      <div className="wrap">
        <button className="control" onClick={attach}>
          <Paperclip size={16} />
          {c.assetId
            ? 'Replace file'
            : isMedia(c.kind)
              ? 'Choose ' + (c.kind === 'pdf' ? 'PDF' : label(c.kind).toLowerCase()) + ' file'
              : 'Attach media'}
        </button>
        {(isMedia(c.kind) || c.kind === 'shot') && c.assetId && (
          <button
            className="control"
            onClick={() => {
              const { duration, width, height, assetName, posterId, ...rest } = c.meta || {}
              change({
                assetId: undefined,
                mediaType: undefined,
                media: undefined,
                meta: c.kind === 'shot' ? { ...rest, duration } : rest,
              })
            }}
          >
            Detach
          </button>
        )}
      </div>
      {!!options.length && (
        <label>
          Use media from board
          <select
            value={
              typeof c.meta?.sourceId === 'string' && options.some((n) => n.id === c.meta?.sourceId)
                ? c.meta.sourceId
                : ''
            }
            onChange={(e) => {
              const n = options.find((n) => n.id === e.target.value)
              if (n) change(borrowedMedia(c, n))
              else {
                const { sourceId, assetName, duration, posterId, ...rest } = c.meta || {}
                change({ assetId: undefined, mediaType: undefined, media: undefined, meta: rest })
              }
            }}
          >
            <option value="">
              {options.some((n) => n.id === c.meta?.sourceId)
                ? 'Detach recording'
                : 'Choose a recording…'}
            </option>
            {options.map((n) => (
              <option value={n.id} key={n.id}>
                {titleOf(n)}
              </option>
            ))}
          </select>
        </label>
      )}
      {isMedia(c.kind) && !c.assetId && <Address c={c} change={change} />}
      {['video', 'audio'].includes(c.kind) && c.mediaType && (
        <div className="wrap">
          <button className="control" onClick={() => action('Make clip', c.id)}>
            <Plus />
            Clip from range
          </button>
          <button className="control" onClick={() => action('Make quote', c.id)}>
            <Plus />
            Quote
          </button>
        </div>
      )}
    </div>
  )
}

export function Inspector({
  c,
  owner,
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
  owner?: Card
  parent: (id: string) => void
}) {
  const [drawer, mount] = useState<HTMLDivElement | null>(null)
  const blocked = branch(b.cards, [c.id]),
    links = b.edges.filter((e) => e.from === c.id || e.to === c.id),
    Icon = icons[c.kind],
    meta = c.meta || {}
  const primaryAsset = isMedia(c.kind) || c.kind === 'clip' || c.kind === 'shot'
  const primaryURL = c.kind === 'source' || c.kind === 'reference'
  const fastBody = ['question', 'quote', 'claim', 'story', 'note', 'task', 'clip'].includes(c.kind)
  return (
    <aside
      className={'inspector panel inspector-' + c.kind}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
          e.preventDefault()
          if (e.target instanceof HTMLElement) e.target.blur()
          close()
        } else if (e.key === 'Escape') {
          if (e.target instanceof HTMLElement) e.target.blur()
          close()
        }
      }}
    >
      <div className="panelTitle">
        <Icon size={18} />
        <b>{label(c.kind)}</b>
        <div className="stretch" />
        <button
          type="button"
          title="Card style"
          aria-label="Card style"
          disabled={c.locked}
          onClick={() => action('Style', c.id)}
        >
          <Palette size={18} />
        </button>
        {!owner && (
          <button
            onClick={() => action(c.locked ? 'Unlock' : 'Lock', c.id)}
            title={c.locked ? 'Unlock' : 'Lock'}
          >
            {c.locked ? <Lock /> : <Unlock />}
          </button>
        )}
        <button onClick={close} aria-label="Close inspector">
          <X />
        </button>
      </div>
      <div className="inscroll">
        {c.kind === 'shot' &&
          c.parentId &&
          b.cards.some((n) => n.id === c.parentId && n.kind === 'scene') && (
            <button className="control" onClick={() => action('Reveal', c.parentId!)}>
              ← Back to storyboard
            </button>
          )}
        {owner && (
          <button className="inherited-info" onClick={() => action('Reveal', owner.id)}>
            <Lock />
            {lockedByGroup(owner)} Show group
          </button>
        )}
        {isFrame(c) && c.locked && (
          <small>
            This frame and all nested cards are locked in place. Unlock the frame to move them.
          </small>
        )}
        {c.mediaType && (
          <button className="mediaBar" onClick={open}>
            {c.mediaType === 'image' ? (
              <Photo c={c} />
            ) : (
              <>
                <Maximize2 /> Open {c.mediaType === 'pdf' ? 'PDF' : c.mediaType}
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
        {linked(c) && (
          <div className="readerButtons">
            <button className="control" onClick={() => action('Open in Transcriber', c.id)}>
              <ExternalLink size={15} />
              Open in Transcriber
            </button>
            <button className="control" onClick={() => action('Refresh quotes', c.id)}>
              Refresh linked quotes
            </button>
          </div>
        )}
        <fieldset disabled={c.locked}>
          {primaryURL && <Address c={c} change={change} />}
          {primaryAsset && <Assets c={c} b={b} change={change} action={action} attach={attach} />}
          <label>
            Title
            <input
              aria-label="Title"
              autoFocus={!fastBody && !c.title && c.kind !== 'source' && !isMedia(c.kind)}
              value={c.title}
              placeholder={fastBody ? 'Optional title' : 'Name this ' + label(c.kind).toLowerCase()}
              onChange={(e) => change({ title: e.target.value }, 'title')}
            />
          </label>

          {chartFromFrame(c) && (
            <button onClick={() => action('Copy research chart', c.id)}>Create editable chart</button>
          )}
          {c.kind === 'image' && <ImageStudio c={c} b={b} change={change} action={action} />}
          <OptionsTarget.Provider value={drawer}>
            {c.kind === 'palette' ? (
              <PaletteEditor c={c} b={b} change={change} action={action} />
            ) : c.kind === 'chart' || c.kind === 'data' ? (
              <DataEditor c={c} b={b} change={change} action={action} />
            ) : c.kind === 'timeline' ? (
              <TimelineEditor c={c} b={b} change={change} action={action} />
            ) : isFrame(c) ? (
              <GroupFields c={c} b={b} change={change} action={action} />
            ) : c.kind === 'note' ? (
              <NoteEditor c={c} change={change} />
            ) : (
              <NodeFields key={c.kind} c={c} b={b} change={change} action={action} />
            )}
          </OptionsTarget.Provider>
        </fieldset>
        <details className="cardOptions" key={c.kind}>
          <summary>Other Options</summary>
          <div>
            {linked(c) && (
              <div className="readerButtons">
                <button className="control" onClick={() => action('Open in Transcriber', c.id)}>
                  <ExternalLink size={15} />
                  Open in Transcriber
                </button>
                <button className="control" onClick={() => action('Refresh quotes', c.id)}>
                  Refresh linked quotes
                </button>
              </div>
            )}
            <fieldset disabled={c.locked}>
              <div className="nf-fields" ref={mount} />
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
              {!primaryAsset && <Assets c={c} b={b} change={change} action={action} attach={attach} />}
              <Membership c={c} b={b} action={action} />
              <h4>Tags and card settings</h4>
              {!primaryURL && !isMedia(c.kind) && <Address c={c} change={change} />}
              <div className="fields">
                <label>
                  Type
                  <select
                    disabled={!!owner}
                    value={c.kind}
                    onChange={(e) => change({ kind: e.target.value as Kind })}
                  >
                    {kinds
                      .filter((k) => k !== 'shot' || c.kind === 'shot')
                      .map((k) => (
                        <option key={k} value={k}>
                          {label(k)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Map parent
                  <select
                    disabled={!!owner}
                    value={c.parentId || ''}
                    onChange={(e) => parent(e.target.value)}
                  >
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
              <button
                className="control"
                disabled={!!owner || c.locked}
                onClick={() => action('Add child', c.id)}
              >
                <Plus /> Child
              </button>
            </div>
          </div>
        </details>
      </div>
      <div className="panelFoot">
        <button className="control" onClick={() => action('Duplicate', c.id)}>
          <Copy />
          Duplicate
        </button>
        <button
          className="dangerText"
          disabled={!!owner || c.locked}
          onClick={() => action('Delete', c.id)}
        >
          <Trash2 />
          Delete
        </button>
        <button
          className="control anotherCard"
          title={'Add another ' + label(c.kind).toLowerCase()}
          aria-label={'Add another ' + label(c.kind).toLowerCase()}
          onClick={() => action('Another', c.id)}
        >
          <Plus size={17} />
        </button>
        <button className="primary" title="Done (Ctrl / ⌘ + Enter)" onClick={close}>
          Done
        </button>
      </div>
    </aside>
  )
}
