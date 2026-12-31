import { EditorialDesk } from './EditorialDesk'
import type { Edition } from './edition'
import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { type Card, type Board, web } from './model'
import { spoken, type Frame, type Finding } from './editorial'
import { Markdown } from './Notes'
import { recordKey } from './researchSources'
import { SceneArt } from './SceneArt'
import { timing, type Pace } from './production'
import './storydesk.css'
function pacing(c: Card) {
  const p = c.meta?.pacing as Pace | undefined
  if (
    p &&
    [p.voice, p.pause, p.answer, p.demo].every((v) => Number.isFinite(v) && v >= 0) &&
    typeof p.art === 'string'
  )
    return p
}
function Clock({ c, lines }: { c: Card; lines: string[] }) {
  const p = pacing(c)
  if (!p) return null
  const { over, words } = timing(lines.join(' '), p)
  return (
    <p className="paceLine">
      {p.voice}s narration · {p.pause}s pause
      {words > 0 &&
        !/\p{Script=Han}/u.test(lines.join('')) &&
        ' · ' + words + '/' + p.voice * 2 + ' words'}
      {p.answer ? ' · ' + p.answer + 's interview' : ''}
      {p.demo ? ' · ' + p.demo + 's demo' : ''}
      {over > 0 && <b> · Trim ~{over}s</b>}
    </p>
  )
}
type Check = Finding & { assigned: string }
function checks(c: Card): Check[] {
  return Array.isArray(c.meta?.checks)
    ? c.meta.checks.filter((q) => typeof q?.text === 'string' && typeof q?.reason === 'string')
    : []
}
const needs = (q: Check) => q.status !== 'Match' && q.status !== 'Cue'
export function Storyboard({ c }: { c: Card }) {
  const f = c.meta?.frameData as Frame | undefined
  const valid =
    f &&
    Array.isArray(f.labels) &&
    f.labels.length >= 2 &&
    f.labels.length <= 3 &&
    f.labels.every((v) => typeof v === 'string')
  const bar =
    valid &&
    f.type === 'BAR' &&
    Array.isArray(f.values) &&
    f.values.length === f.labels.length &&
    f.values.every((v) => Number.isFinite(v) && v >= 0) &&
    Math.max(...f.values) > 0
  const pending = checks(c).filter(needs).length
  const labels = valid
    ? f.labels
    : [String(c.meta?.clock || '').split('–')[0], String(c.meta?.clock || '').split('–')[1]]
  return (
    <div className="storyFrame" data-type={valid ? String(f.type) : 'TIME'}>
      <div>
        <b>{valid ? (f.fallback ? 'Cue · ' : '') + String(f.caption) : 'Scene timing'}</b>
        {!!pending && <small>{pending} to check</small>}
      </div>
      {pacing(c) && <SceneArt art={pacing(c)!.art} />}
      {bar ? (
        <div className="barPlot">
          {labels.map((label, i) => (
            <div key={i}>
              <span>{label}</span>
              <div>
                <i style={{ width: (100 * f!.values![i]) / Math.max(...f!.values!) + '%' }} />
              </div>
              <b>{f!.values![i]}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="flowPlot">
          {labels.map((label, i) => (
            <div key={i}>
              {i > 0 && (f?.type === 'VS' ? <small>vs</small> : <ArrowRight size={15} />)}
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      {typeof c.meta?.frameSources === 'string' && <Markdown value={c.meta.frameSources} />}
    </div>
  )
}
const clean = (text: string) =>
  text
    .replace(/\[W\d+\](?:\([^)]+\))?/g, '')
    .replace(/\*\*/g, '')
    .trim()
type Row = { scene: Card; lines: string[]; sources: Card[]; missing: boolean }
export function StoryDesk({
  cards,
  read,
  jump,
}: {
  cards: Card[]
  read: (id: string) => Promise<Board | undefined>
  jump: (c: Card) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [tab, setTab] = useState('Scenes')
  const [filter, setFilter] = useState('All')
  const [busy, setBusy] = useState(false)
  async function show() {
    setBusy(true)
    const scenes = cards
      .filter((c) => c.meta?.researchScene && c.meta?.clock)
      .sort((a, b) => Number(a.meta?.sequence) - Number(b.meta?.sequence))
    const result = await Promise.all(
      scenes.map(async (scene) => {
        const id = scene.meta?.destinationId
        const board = scene.meta?.inlineScene
          ? { cards }
          : typeof id === 'string'
            ? await read(id).catch(() => undefined)
            : undefined
        const lines = (board?.cards || [])
          .filter(
            (c) =>
              c.meta?.researchDraft &&
              c.meta?.researchChapter === scene.meta?.researchChapter &&
              (!scene.meta?.inlineScene || c.groupId === scene.groupId) &&
              spoken.test(String(c.meta?.subheading)),
          )
          .map((c) => clean(c.body))
        return {
          scene,
          lines,
          missing: !board,
          sources: (board?.cards || []).filter((c) => !!c.meta?.researchSource),
        }
      }),
    )
    setRows(result)
    setBusy(false)
    setFilter('All')
    setTab('Scenes')
    dialog.current?.showModal()
  }
  const ledger = new Map<string, Map<string, Card>>()
  for (const c of rows.flatMap((r) => r.sources)) {
    const url = web(c.meta?.sourcePage) || web(c.url)
    if (!url) continue
    const key = recordKey({ url, title: c.title })
    if (!ledger.has(key)) ledger.set(key, new Map())
    ledger.get(key)!.set(url, c)
  }
  const script = rows.flatMap((r) => r.lines).join('\n\n')
  const pending = rows.flatMap((r) => checks(r.scene)).filter(needs).length
  const review = rows[0]?.scene.meta?.review
  const edition = rows[0]?.scene.meta?.edition as Edition | undefined
  const visibleCheck = (q: Check) =>
    filter === 'All' ||
    (filter === 'Presenter review'
      ? needs(q) && spoken.test(q.role || '')
      : filter === 'PDF pages and holds'
        ? !!q.pageIssue || q.status === 'Conflict'
        : filter === 'Needs review'
          ? needs(q)
          : filter === 'Narration'
            ? spoken.test(q.role || '')
            : filter === 'Graphics'
              ? q.graphic
              : filter === 'Production cues'
                ? q.status === 'Cue'
                : !!q.previous)
  return (
    <>
      <button className="deskLaunch" disabled={busy} onClick={show} aria-label="Open story desk">
        {busy ? 'Loading…' : 'Story desk'}
      </button>
      {createPortal(
        <dialog ref={dialog} className="storyDesk" onKeyDown={(e) => e.stopPropagation()}>
          <header>
            <strong>Story desk</strong>
            <button aria-label="Close story desk" onClick={() => dialog.current?.close()}>
              <X size={20} />
            </button>
          </header>
          <nav>
            {['Scenes', 'Script', 'Claims', 'Sources', ...(edition ? ['Review'] : [])].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
                {t === 'Claims' && pending ? ' · ' + pending : ''}
              </button>
            ))}
          </nav>
          <div key={tab} className="deskBody">
            {tab === 'Scenes' && typeof review === 'string' && review && (
              <details>
                <summary>Editor’s changes</summary>
                <Markdown value={review} />
              </details>
            )}
            {tab === 'Script' && (
              <p>
                {script.split(/\s+/).filter(Boolean).length} words · Estimated at 120 words/minute or 4
                Chinese characters/second. Check with a timed read.
              </p>
            )}
            {tab === 'Claims' && (
              <p>
                AI assessment at generation. Check the original passages and any subsequent edits before
                recording. {pending} {pending === 1 ? 'line needs' : 'lines need'} review.{' '}
                <select
                  aria-label="Filter checks"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {[
                    'All',
                    'Presenter review',
                    'PDF pages and holds',
                    'Needs review',
                    'Narration',
                    'Graphics',
                    'Production cues',
                    'Repaired',
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </p>
            )}
            {tab === 'Claims' &&
              filter !== 'All' &&
              !rows.some((r) => checks(r.scene).some(visibleCheck)) && (
                <p>No checks match this filter.</p>
              )}
            {tab === 'Review' ? (
              <EditorialDesk
                edition={edition}
                findings={rows.flatMap((r) => checks(r.scene))}
                focus={(f) => {
                  setFilter(f)
                  setTab('Claims')
                }}
              />
            ) : tab === 'Sources' ? (
              <>
                <p>
                  {ledger.size} distinct records on scene pages · Open individual page references below.
                </p>
                {[...ledger].map(([id, entries]) => (
                  <article key={id}>
                    <small>{String(entries.values().next().value?.meta?.researchSource)}</small>
                    {[...entries].map(([url, c]) => (
                      <p key={url}>
                        <a target="_blank" rel="noreferrer" href={url}>
                          {c.title} ↗
                        </a>
                      </p>
                    ))}
                  </article>
                ))}
              </>
            ) : (
              rows
                .filter(
                  (r) => tab !== 'Claims' || filter === 'All' || checks(r.scene).some(visibleCheck),
                )
                .map(({ scene: c, lines, missing }) => (
                  <article key={c.id}>
                    <small>{String(c.meta?.clock)}</small>
                    <h3>{c.title}</h3>
                    {missing && <p>Scene page unavailable.</p>}
                    {tab === 'Scenes' ? (
                      <>
                        <Storyboard c={c} />
                        <p>{c.body}</p>
                        <Clock c={c} lines={lines} />
                        <button
                          disabled={missing}
                          onClick={() => {
                            dialog.current?.close()
                            jump(c)
                          }}
                        >
                          Open scene ↗
                        </button>
                      </>
                    ) : tab === 'Script' ? (
                      lines.length ? (
                        <>
                          <Clock c={c} lines={lines} />
                          {lines.map((l, i) => (
                            <p key={i}>{l}</p>
                          ))}
                        </>
                      ) : (
                        <p>Check missing narration.</p>
                      )
                    ) : (
                      <>
                        {!checks(c).length && <p>No final checks available.</p>}
                        {checks(c)
                          .filter(visibleCheck)
                          .map((q, i) => (
                            <details key={i} open={needs(q)}>
                              <summary>
                                <b className={needs(q) ? 'needs' : ''}>{String(q.status)}</b> {q.text}
                              </summary>
                              {typeof q.assigned === 'string' && q.assigned && (
                                <Markdown value={'Draft sources  ' + q.assigned} />
                              )}
                              {q.pageIssue && <p>{String(q.pageIssue)}</p>}
                              <Markdown value={q.reason} />
                              {q.previous && typeof q.previous.text === 'string' && (
                                <details>
                                  <summary>Before correction · {String(q.previous.status)}</summary>
                                  <p>{q.previous.text}</p>
                                  {typeof q.previous.reason === 'string' && (
                                    <Markdown value={q.previous.reason} />
                                  )}
                                </details>
                              )}
                            </details>
                          ))}
                      </>
                    )}
                  </article>
                ))
            )}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  )
}
