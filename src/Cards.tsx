import {ResearchRoot,ResearchCard,ResearchScene} from "./ResearchCards"
import { Volume } from './Volume'
import { PdfReader, type PdfQuote } from './PdfReader'
import { usePlayback, pdfSource, pdfFile } from './media'
import { clock } from './nodes'
import './playback.css'
import { Markdown } from './Notes'
import { NodeSummary } from './NodeFields'
import { useEffect, useState, memo } from 'react'
import {
  Palette,ChartColumn,Table2,Lightbulb,
  Clapperboard,
  Globe2,
  Image as ImageIcon,
  NotebookPen,
  FileText,
  Check,
  Clock3,
  Quote,
  Link2,
  Layers,
  Film,
  FileQuestion,
  LockKeyhole,
  Music,
  ClipboardList,
  BookOpen,
  MessageSquare,
  ScanLine,
  Maximize2,
  Play,
  Pause,
  LoaderCircle,
  ArrowUpRight,
  Download,
} from 'lucide-react'
import { type Card, type Kind, web, time, titleOf, isAxis } from './model'
import { frames } from './sample'
import { getBlob } from './projects'
export const icons: Record<Kind, typeof Quote> = {
  palette:Palette,chart:ChartColumn,data:Table2,note: Lightbulb,
  task: ClipboardList,
  group: Layers,
  quote: Quote,
  reference: ScanLine,
  story: BookOpen,
  source: Globe2,
  clip: Clapperboard,
  scene: Film,
  shot: Clapperboard,
  question: FileQuestion,
  timeline: Clock3,
  claim: MessageSquare,
  audio: Music,
  image: ImageIcon,
  pdf: FileText,
  video: Film,
}
export const label = (kind: Kind) =>
  kind==='palette'?'Color Palette':kind==='data'?'Data table':kind === 'pdf' ? 'PDF' : kind.slice(0, 1).toUpperCase() + kind.slice(1)
// An unresolved local file is undefined. An empty string means a missing or rejected source.
export function useMedia(c: Card, enabled = true) {
  const [resolved, set] = useState<{ key: string; url: string }>()
  const asset = enabled ? c.assetId : undefined
  const local = asset && !Object.hasOwn(frames, asset) ? asset : ''
  const pdf = c.mediaType === 'pdf'
  const key = local + (pdf ? '/pdf' : '/media')
  useEffect(() => {
    set(undefined)
    if (!local) return
    let active = true,
      url = ''
    getBlob(local)
      .then(async (file) => {
        if (!active) return
        const blob = file && pdf ? await pdfFile(file) : file
        if (!active) return
        if (blob) url = URL.createObjectURL(blob)
        set({ key, url })
      })
      .catch(() => {
        if (active) set({ key, url: '' })
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [local, key, pdf])
  if (!enabled) return
  if (local) return resolved?.key === key ? resolved.url : undefined
  if (asset) return frames[asset]
  return c.mediaType ? web(c.url) : ''
}
export function Photo({ c, open }: { c: Card; open?: () => void }) {
  const url = useMedia(c),
    [failed, set] = useState(false)
  useEffect(() => set(false), [url])
  return (
    <div className="photo">
      {url && !failed ? (
        <img
          src={url}
          alt={c.title}
          draggable={false}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => set(true)}
        />
      ) : (
        <span>
          <ImageIcon size={22} /> {failed || url === '' ? 'Relink image' : 'Loading…'}
        </span>
      )}
      {open && (
        <button
          className="expandPhoto"
          title="Open image"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            open()
          }}
        >
          <Maximize2 size={16} />
        </button>
      )}
    </div>
  )
}
export const listItems = (c: Card) => c.body.split('\n').filter((x) => x.trim())
export function Tasks({ c, change }: { c: Card; change: (p: Partial<Card>) => void }) {
  const rows = listItems(c)
  const multi = rows.some((l) => /^\[[ xX]\]/.test(l))
  return (
    <div className="tasks">
      {(multi ? rows : [c.body || c.title || 'New task']).map((l, i) => {
        const yes = multi ? /^\[x\]/i.test(l) : c.done
        return (
          <button
            key={i}
            disabled={c.locked}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              if (!multi) return change({ done: !yes })
              const body = rows
                .map((v, j) => (i === j ? (yes ? '[ ] ' : '[x] ') + v.replace(/^\[[xX ]\]\s*/, '') : v))
                .join('\n')
              change({ body, done: body.split('\n').every((r) => /^\[x\]/i.test(r)) })
            }}
            className={yes ? 'checked' : ''}
          >
            <i>{yes && <Check size={13} strokeWidth={3} />}</i>
            <span>{l.replace(/^\[[xX ]\]\s*/, '') || 'New task'}</span>
          </button>
        )
      })}
    </div>
  )
}
function InlinePdf({ c, open, quote }: { c: Card; open: () => void; quote?: PdfQuote }) {
  const url = useMedia(c)
  return <PdfReader c={c} url={url} open={open} quote={quote} />
}
export const Face = memo(function Face({
  c,
  change,
  open,
  quote,
  map = false,
}: {
  c: Card
  change: (p: Partial<Card>) => void
  open: () => void
  quote?: PdfQuote
  map?: boolean
}) {
  const Icon = icons[c.kind] || NotebookPen,
    visual = c.mediaType === 'image' && (c.url || c.assetId),
    cover = !!c.meta?.cover && !map
  if(!map&&c.meta?.researchScene&&c.kind==='note') return <ResearchScene c={c}/>
  if(!map&&c.meta?.researchRoot&&c.kind==='note') return <ResearchRoot c={c}/>
  if(!map&&c.meta?.researchSource&&!c.assetId&&web(c.url)&&(c.kind==='source'||c.kind==='image'||(c.kind==='video'&&!c.mediaType)))
    return <ResearchCard c={c} key={c.url} open={open} change={change}/>
  if (isAxis(c) && !map) {
    const m = c.meta as any,
      vert = m.direction === 'v'
    return (
      <div className="axis" style={{ background: c.color || '#7861ef' }}>
        {Array.isArray(m.timestamps) &&
          m.timestamps.map((t: any, i: number) => (
            <i
              key={i}
              style={{
                top: vert ? Number(t?.y) : '50%',
                left: vert ? '50%' : Number(t?.x),
                background: c.color || '#7861ef',
              }}
            />
          ))}
      </div>
    )
  }
  if (c.kind === 'group' && !map && c.meta?.legacyGroup) return <strong>{titleOf(c)}</strong>
  if (c.meta?.palette && !map)
    return (
      <div className="palette">
        <b>{c.title}</b>
        <div>
          {(c.body.match(/#[a-f\d]{6}/gi) || []).map((v, i) => (
            <span key={i} title={v} style={{ background: v }} />
          ))}
        </div>
      </div>
    )
  if (!map && c.mediaType === 'pdf')
    return <InlinePdf key={c.assetId || c.url} c={c} open={open} quote={quote} />
  if (!map && (c.mediaType === 'video' || c.mediaType === 'audio') && (c.assetId || c.url))
    return (
      <InlineMedia
        key={JSON.stringify([c.mediaType, c.assetId, c.url, c.start, c.end])}
        c={c}
        open={open}
      />
    )
  if (!map && ['image', 'video', 'audio', 'pdf'].includes(c.kind) && !c.mediaType)
    return (
      <div className="pb-empty">
        <b>{c.title || label(c.kind)}</b>
        <button type="button" onPointerDown={stop} onDoubleClick={stop} onClick={() => open()}>
          <Icon size={20} />
          <strong>Add {c.kind === 'pdf' ? 'PDF' : c.kind}</strong>
          <small>{c.kind==='image'?'Choose a file or paste a link · Search · Generate':'Choose a file or paste a link'}</small>
        </button>
      </div>
    )
  if (visual)
    return (
      <>
        <Photo c={c} open={open} />
        <div className={'caption ' + (cover ? 'cover' : '')}>
          <b>{titleOf(c)}</b>
          {!map&&c.kind==='image'&&<small className="origin35">{String(c.meta?.provenance|| (c.assetId?'Uploaded':'Unverified'))}</small>}
          {!map && c.kind !== 'image' && <NodeSummary c={c} />}
          {c.body && !map && <p>{c.body}</p>}
        </div>
      </>
    )
  return (
    <div className={'cardContent'+(c.meta?.researchDraft&&!map?' researchFinding':'')}>
      {c.kind !== 'note' && c.kind !== 'task' && !map && (
        <div className="kindline">
          <Icon size={15} />
          {label(c.kind)}
          {time(c) && <span>{time(c)}</span>}
        </div>
      )}
      {(c.title || !c.body) && (
        <b className="headline">
          {!map && (c.kind === 'note' || c.kind === 'task') && <Icon size={19} />}
          {c.title || label(c.kind)}
        </b>
      )}
      {!map && <NodeSummary c={c} />}
      {c.kind === 'source' && web(c.url) && (
        <a href={web(c.url)} target="_blank" rel="noopener noreferrer" className="rv-source">
          <Link2 size={14} />
          {new URL(c.url!).hostname}
        </a>
      )}
      {(c.kind === 'note' || c.meta?.researchDraft === true) && !map && !c.meta?.legacyText && c.body ? (
        <Markdown value={c.body} />
      ) : c.kind === 'task' && !map ? (
        <Tasks c={c} change={change} />
      ) : (
        c.body && <p>{c.body}</p>
      )}
      {c.translation && !map && <p className="translation">{c.translation}</p>}
      {!c.body && c.kind !== 'source' && c.url && !map && (
        <p>
          <Link2 size={14} /> {web(c.url) && new URL(c.url).hostname}
        </p>
      )}
      {!!c.tags?.length && !map && (
        <div className="tags">
          {c.tags.map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      )}
    </div>
  )
})
export function LockBadge() {
  return (
    <span className="lockBadge">
      <LockKeyhole size={13} />
    </span>
  )
}

function stop(e: React.SyntheticEvent) {
  e.stopPropagation()
}

function elapsed(value?: number) {
  if (value == null || !Number.isFinite(value)) return '–:––'
  return clock(Math.floor(value)).replace(/^0(?=\d:)/, '')
}

function InlineMedia({ c, open }: { c: Card; open: () => void }) {
  // Defer the blob lookup, URL creation and network access until an explicit Play.
  const [requested, request] = useState(false)
  const [muted, mute] = useState(false)
  const src = useMedia(c, requested)
  const player = usePlayback(c, src, true)
  const { ref, events, active, busy, position, range } = player
  const Media = c.mediaType === 'video' ? 'video' : 'audio'
  const Icon = icons[c.kind]
  const title = titleOf(c)
  const poster = c.meta?.posterId
  const posterURL =
    Media === 'video' && typeof poster === 'string' && Object.hasOwn(frames, poster)
      ? frames[poster]
      : undefined
  const failed = src === '' ? 'File missing. Reattach it in the editor.' : player.error
  const loading = busy || (requested && src === undefined)
  const action = active ? 'Pause' : loading ? 'Cancel' : 'Play'
  const segment = c.start != null || c.end != null
  const length = range.end == null ? undefined : Math.round((range.end - range.start) * 1000) / 1000
  const current = Math.max(0, position - range.start)
  const rangeLabel = segment ? clock(range.start) + ' – ' + (clock(range.end) || '…') : ''
  function toggle() {
    if (src) player.toggle()
    else request(!requested)
  }
  return (
    <div className={'pb-card pb-' + Media}>
      <div className="pb-heading" title={title}>
        <Icon size={16} />
        <b>{title}</b>
      </div>
      {(segment || c.speaker) && (
        <div className="pb-range">
          {c.speaker && <span>{c.speaker}</span>}
          {segment && <time title="In – Out">{rangeLabel}</time>}
        </div>
      )}
      <div
        className="pb-player"
        role="group"
        aria-label={label(c.mediaType!) + ' player for ' + title}
        onPointerDown={stop}
        onClick={stop}
        onDoubleClick={stop}

        onKeyDown={(e) => {
          if (e.key !== 'Escape') stop(e)
        }}
      >
        <Media
          ref={(node) => {
            ref.current = node
          }}
          aria-label={title}
          playsInline
          muted={muted}
          preload="none"
          poster={posterURL}
          src={src || undefined}
          {...events}
        />
        {Media === 'video' && (
          <button
            type="button"
            className="pb-screen"
            aria-label={action + ' video'}
            tabIndex={-1}
            onClick={toggle}
          >
            {!requested && <Play size={23} fill="currentColor" />}
          </button>
        )}
        {failed && (
          <span className="pb-error" role="alert" title={failed}>
            {failed}
          </span>
        )}
        <div className="pb-controls">
          <button type="button" title={action} aria-label={action} onClick={toggle}>
            {loading ? (
              <LoaderCircle size={16} className="pb-loading" />
            ) : active ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" />
            )}
          </button>
          <time title={rangeLabel || clock(length)}>
            <span>{elapsed(current)} / </span>
            {length && length < 1 ? length + 's' : elapsed(length)}
          </time>
          <input
            aria-label="Seek"
            style={{
              backgroundImage:
                'linear-gradient(to right,#b69bff ' +
                (length ? (100 * current) / length : 0) +
                '%,#ffffff55 0%)',
            }}
            type="range"
            step="any"
            min={range.start}
            max={range.end ?? range.start + 1}
            disabled={!src || !length || !Number.isFinite(length) || !!range.error}
            value={position}
            aria-valuetext={clock(position)}
            onChange={(e) => player.seek(e.currentTarget.valueAsNumber)}
          />
          <Volume media={ref} muted={muted} mute={mute} />
          <button
            type="button"
            title="Expand player"
            aria-label="Expand player"
            onClick={() => {
              ref.current?.pause()
              open()
            }}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
      {(c.body || c.translation) && (
        <div className="pb-caption">
          {c.body && <p title={c.body}>{c.body}</p>}
          {c.translation && <p title={c.translation}>{c.translation}</p>}
        </div>
      )}
    </div>
  )
}

function ExpandedPlayer({ c, src }: { c: Card; src: string }) {
  const { ref, events, error } = usePlayback(c, src, false)
  const Media = c.mediaType === 'video' ? 'video' : 'audio'
  return (
    <>
      <Media
        ref={(node) => {
          ref.current = node
        }}
        controls
        playsInline
        preload="metadata"
        src={src}
        aria-label={titleOf(c)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') stop(e)
        }}
        {...events}
      />
      {error && <p role="alert">{error}</p>}
    </>
  )
}

function ZoomableImage({ c, url }: { c: Card; url: string }) {
  const [zoom, set] = useState(false),
    [failed, fail] = useState(false)
  if (failed) return <p role="alert">Image unavailable. Check the link or attach the file again.</p>
  return (
    <div className={'bs-fullimage ' + (zoom ? 'native' : 'fit')} tabIndex={0}>
      <img
        src={url}
        alt={titleOf(c)}
        role="button"
        title={zoom ? 'Fit image' : 'Zoom image'}
        aria-label={zoom ? 'Fit image' : 'Zoom image'}
        tabIndex={0}
        onClick={() => set(!zoom)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            set(!zoom)
          }
        }}
        onError={() => fail(true)}
        referrerPolicy="no-referrer"
      />
    </div>
  )
}
export function MediaPreview({ c, quote }: { c: Card; quote?: PdfQuote }) {
  const url = useMedia(c)
  if (url === undefined) return <p>Loading media…</p>
  if (!url) return <p>Preview unavailable. Attach a local file or check the source link.</p>
  if (c.mediaType === 'video' || c.mediaType === 'audio')
    return <ExpandedPlayer c={c} src={url} key={c.id} />
  if (c.mediaType === 'pdf') {
    const source = pdfSource(url)
    if (source === 'external')
      return (
        <>
          <PdfReader c={c} url={url} quote={quote} />
          <a className="pb-document" href={url} target="_blank" rel="noopener noreferrer">
            <ArrowUpRight size={16} /> Open PDF
          </a>
        </>
      )
    if (source !== 'local') return <p>Use an HTTPS link or attach a PDF file.</p>
    return (
      <>
        <PdfReader c={c} url={url} quote={quote} />
        <a className="pb-document" href={url} download={titleOf(c).replace(/\.pdf$/i, '') + '.pdf'}>
          <Download size={16} /> Download PDF
        </a>
      </>
    )
  }
  return <ZoomableImage c={c} url={url} key={url} />
}
