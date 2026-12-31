import { Storyboard, StoryDesk } from './StoryDesk'
import { createContext, useContext, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Expand,
  FileText,
  Globe2,
  Play,
  SearchCheck,
} from 'lucide-react'
import { type Card, web } from './model'
import { resource, youtubeStart, type Format } from './researchSources'
import './research-cards.css'

export function ResearchRoot({ c }: { c: Card }) {
  const counts = c.meta?.summary as Record<Format, number>
  const warnings = Array.isArray(c.meta?.issues)
    ? c.meta.issues.filter((x) => typeof x === 'string')
    : []
  return (
    <div className="evidenceBrief">
      <b>
        <SearchCheck size={16} /> Research brief
      </b>
      <h3>{c.title}</h3>
      <p>{c.body}</p>
      <div aria-label="Sources at creation">
        {(['Web', 'PDF', 'Document', 'Image', 'YouTube'] as const).map(
          (k) =>
            Number(counts?.[k]) > 0 && (
              <span key={k}>
                {counts[k]} {k}
              </span>
            ),
        )}
      </div>
      {warnings.length ? (
        <small>{warnings.join(' ')}</small>
      ) : (
        <small>Check the originals before using claims or footage.</small>
      )}
    </div>
  )
}

export function ResearchCard({
  c,
  open,
  change,
}: {
  c: Card
  open: () => void
  change: (p: Partial<Card>) => void
}) {
  const [loaded, load] = useState(false),
    [failed, fail] = useState(false)
  const url = web(c.url),
    origin = web(c.meta?.sourcePage)
  const item = resource({ url, title: c.title }),
    id = item?.video
  const image = c.kind === 'image'
  const thumbnail = image ? url : item?.preview
  const src = image ? origin || url : url
  const label = image
    ? 'Image'
    : id
      ? 'YouTube'
      : item?.format === 'Document'
        ? 'Document'
        : 'Web source'
  const Icon = image ? Camera : id ? Play : item?.format === 'Document' ? FileText : Globe2
  const credit = typeof c.meta?.credit === 'string' ? c.meta.credit : ''
  const licence = typeof c.meta?.licence === 'string' ? c.meta.licence : ''
  const licenceURL = web(c.meta?.licenceURL)
  const host = src ? new URL(src).hostname.replace(/^www\./, '') : ''
  const start = id ? youtubeStart(url) : 0
  const auto =
    !!thumbnail &&
    /^https:\/\/(?:commons\.wikimedia\.org|upload\.wikimedia\.org|api\.openverse\.org|i\.ytimg\.com)\//.test(
      thumbnail,
    )
  return (
    <div className="evidenceCard">
      {thumbnail &&
        (loaded && id ? (
          <iframe
            title={c.title}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="fullscreen; encrypted-media; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            src={'https://www.youtube-nocookie.com/embed/' + id + '?start=' + start + '&autoplay=1'}
          />
        ) : (
          <button
            className="evPreview"
            onClick={() => (id ? load(true) : !auto && !loaded ? load(true) : open())}
            aria-label={
              id ? 'Play YouTube preview' : !auto && !loaded ? 'Load remote image' : 'Enlarge image'
            }
          >
            {!failed && (auto || loaded) && (
              <img
                loading="lazy"
                referrerPolicy="no-referrer"
                draggable={false}
                alt={c.title}
                src={thumbnail}
                onError={() => fail(true)}
              />
            )}
            {failed ? (
              <span>{id ? 'Play on YouTube' : 'Preview unavailable · open source'}</span>
            ) : !auto && !loaded ? (
              <span>Load image from {host}</span>
            ) : id ? (
              <Play size={30} fill="white" />
            ) : (
              <Expand size={21} />
            )}
          </button>
        ))}
      <div className="evInfo">
        <small>
          <Icon size={14} />
          {label}
          <select
            aria-label="Source review"
            value={String(c.meta?.verification || 'Unchecked')}
            onChange={(e) => change({ meta: { ...c.meta, verification: e.target.value } })}
          >
            {['Unchecked', 'Reviewing', 'Useful', 'Disputed', 'Off topic'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </small>
        <b title={c.title}>{c.title}</b>
        {image && (
          <span title={credit}>
            {credit || 'Check author and usage rights'}{' '}
            {licenceURL ? (
              <a href={licenceURL} target="_blank" rel="noreferrer">
                {licence}
              </a>
            ) : (
              licence
            )}
          </span>
        )}
        {c.body && <span>{c.body}</span>}
        {!!src && (
          <a className="evOpen" href={src} target="_blank" rel="noopener noreferrer">
            {id ? 'Watch on YouTube' : image ? 'Source · ' + host : host}
            <ArrowUpRight size={14} />
          </a>
        )}
      </div>
    </div>
  )
}

export function topicName(g: Card, cards: Card[]) {
  const scene = cards.find((c) => c.groupId === g.id && c.kind==='note' && c.meta?.researchScene)
  return scene ? [scene.meta?.clock, scene.title].filter(Boolean).join(' · ') : g.title
}

export function ResearchJump({
  cards,
  go,
  read,
}: {
  read: (id: string) => Promise<import('./model').Board | undefined>
  cards: Card[]
  go: (ids: string[]) => void
}) {
  const groups = cards.filter((c) => c.kind === 'group' && c.meta?.researchTopic)
  const jump = useContext(OpenResearchPage)
  const map = groups.find((g) => g.meta?.destination)
  if (!groups.length) return null
  const root = cards.find((c) => c.meta?.researchRoot)
  return (
    <div className="researchJump dock">
      {cards.some((c) => c.meta?.researchScene && c.meta.clock) ? (
        <StoryDesk cards={cards} read={read} jump={jump} />
      ) : (
        <BookOpen size={15} />
      )}
      <select
        value=""
        aria-label="Explore research topics"
        onChange={(e) => {
          const id = e.target.value
          if (id === 'map' && map) return jump(map)
          if (id) go(id === 'all' ? [] : [id])
        }}
      >
        <option disabled value="">
          Topics ({groups.length})
        </option>
        {map && <option value="map">Back to overview</option>}
        <option value="all">Full board</option>
        {root && <option value={root.id}>Research brief</option>}
        {groups.map((g) => (
          <optgroup key={g.id} label={topicName(g, cards)}>
            <option value={g.id}>{topicName(g, cards)}</option>
            {!g.meta?.folded &&
              cards
                .filter((c) => c.groupId === g.id)
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {String(c.meta?.researchSource || 'Finding')} · {c.title.slice(0, 65)}
                  </option>
                ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

export const OpenResearchPage = createContext<(c: Card) => void>(() => {})
export function ResearchScene({ c }: { c: Card }) {
  const go = useContext(OpenResearchPage)
  const n = Number(c.meta?.sequence) || 1,
    total = Number(c.meta?.total) || 1
  return (
    <div className="researchScene">
      <div className="sceneBanner">
        <div>
          <span>
            {c.meta?.clock ? 'Scene' : 'Topic'} {String(n).padStart(2, '0')}
          </span>
          <span>{String(c.meta?.clock || '')}</span>
        </div>
        <strong>{c.title}</strong>
        <div aria-hidden className="sceneProgress">
          {Array.from({ length: Math.min(40, Math.max(1, total)) }, (_, i) => (
            <i className={i + 1 === n ? 'now' : ''} key={i} />
          ))}
        </div>
      </div>
      <p>{c.body}</p>
      {c.meta?.studio ? (
        <Storyboard c={c} />
      ) : (
        typeof c.meta?.pictureCue === 'string' && (
          <div className="pictureCue">
            <Camera size={16} />
            <span>{c.meta.pictureCue}</span>
          </div>
        )
      )}
      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => go(c)}>
        <BookOpen size={16} />
        {c.meta?.inlineScene ? 'Focus script' : 'Open notes'} <ArrowUpRight size={15} />
      </button>
    </div>
  )
}
