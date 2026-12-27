import { Markdown } from './Notes'
import { NodeSummary } from './NodeFields'
import { useEffect, useState, memo } from 'react'
import {
  Lightbulb,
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
} from 'lucide-react'
import { type Card, type Kind, web, time, titleOf, isAxis } from './model'
import { frames } from './sample'
import { getBlob } from './projects'
export const icons: Record<Kind, typeof Quote> = {
  note: Lightbulb,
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
  kind === 'pdf' ? 'PDF' : kind.slice(0, 1).toUpperCase() + kind.slice(1)
export function useMedia(c: Card) {
  const [resolved, set] = useState('')
  useEffect(() => {
    let active = true,
      url = ''
    if (c.assetId && !Object.hasOwn(frames, c.assetId))
      getBlob(c.assetId).then((file) => {
        if (active && file) {
          url = URL.createObjectURL(file)
          set(url)
        }
      })
    else set('')
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [c.assetId])
  if (c.assetId) return Object.hasOwn(frames, c.assetId) ? frames[c.assetId] : resolved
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
          <ImageIcon size={22} /> {failed ? 'Relink image' : 'Loading…'}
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
            <span>{l.replace(/^\[[xX ]\]\s*/, '')}</span>
          </button>
        )
      })}
    </div>
  )
}
export const Face = memo(function Face({
  c,
  change,
  open,
  map = false,
}: {
  c: Card
  change: (p: Partial<Card>) => void
  open: () => void
  map?: boolean
}) {
  const Icon = icons[c.kind] || NotebookPen,
    visual = c.mediaType === 'image' && (c.url || c.assetId),
    cover = !!c.meta?.cover && !map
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
  if (visual)
    return (
      <>
        <Photo c={c} open={open} />
        <div className={'caption ' + (cover ? 'cover' : '')}>
          <b>{titleOf(c)}</b>
          {!map && c.kind !== 'image' && <NodeSummary c={c} />}
          {c.body && !map && <p>{c.body}</p>}
        </div>
      </>
    )
  return (
    <div className="cardContent">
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
      {c.kind === 'note' && !map && !c.meta?.legacyText && c.body ? (
        <Markdown value={c.body} />
      ) : c.kind === 'task' && !map ? (
        <Tasks c={c} change={change} />
      ) : (
        c.body && (
          <p
            style={typeof c.meta?.fontSize === 'number' && !map ? { fontSize: c.meta.fontSize } : undefined}
          >
            {c.body}
          </p>
        )
      )}
      {c.translation && !map && <p className="translation">{c.translation}</p>}
      {!c.body && c.url && !map && (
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
export function MediaPreview({ c }: { c: Card }) {
  const url = useMedia(c)
  if (!url) return <p>Preview unavailable. Attach a local file or check the source link.</p>
  const playRange = {
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const media = e.currentTarget
      if (c.start != null && c.start < media.duration) media.currentTime = c.start
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const media = e.currentTarget
      if (!media.paused && c.end != null && media.currentTime >= c.end) media.pause()
    },
    onPlay: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const media = e.currentTarget
      if (c.end != null && media.currentTime >= c.end) media.currentTime = c.start || 0
    },
  }
  if (c.mediaType === 'video') return <video controls playsInline src={url} {...playRange} />
  if (c.mediaType === 'audio') return <audio controls src={url} {...playRange} />
  if (c.mediaType === 'pdf' && url.startsWith('blob:'))
    return <iframe className="pdf" src={url} title="PDF" />
  return <img src={url} referrerPolicy="no-referrer" alt={c.title} />
}
export function LockBadge() {
  return (
    <span className="lockBadge">
      <LockKeyhole size={13} />
    </span>
  )
}
