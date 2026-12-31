import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { type Card, type Board, web } from './model'
import { spoken, type Frame, type Finding } from './editorial'
import { Markdown } from './Notes'
import { recordKey } from './researchSources'
import './storydesk.css'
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
        <b>{valid ? (f.fallback ? 'Cue · ' : '')+String(f.caption) : 'Scene timing'}</b>
        {!!pending && <small>{pending} to check</small>}
      </div>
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
  const [busy, setBusy] = useState(false)
  async function show() {
    setBusy(true)
    const scenes = cards
      .filter((c) => c.meta?.researchScene && c.meta?.clock)
      .sort((a, b) => Number(a.meta?.sequence) - Number(b.meta?.sequence))
    const result = await Promise.all(
      scenes.map(async (scene) => {
        const id = scene.meta?.destinationId
        const board = typeof id === 'string' ? await read(id).catch(() => undefined) : undefined
        const lines = (board?.cards || [])
          .filter(
            (c) =>
              c.meta?.researchDraft &&
              c.meta?.researchChapter === scene.meta?.researchChapter &&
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
            {['Scenes', 'Script', 'Claims', 'Sources'].map((t) => (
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
              <p>{script.split(/\s+/).filter(Boolean).length} words · As written on the scene pages</p>
            )}
            {tab === 'Claims' && (
              <p>
                AI assessment at generation. Check the original passages and any subsequent edits before
                recording. {pending} lines need review.
              </p>
            )}
            {tab === 'Sources' ? (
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
              rows.map(({ scene: c, lines, missing }) => (
                <article key={c.id}>
                  <small>{String(c.meta?.clock)}</small>
                  <h3>{c.title}</h3>
                  {missing && <p>Scene page unavailable.</p>}
                  {tab === 'Scenes' ? (
                    <>
                      <Storyboard c={c} />
                      <p>{c.body}</p>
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
                      lines.map((l, i) => <p key={i}>{l}</p>)
                    ) : (
                      <p>Check missing narration.</p>
                    )
                  ) : (
                    <>
                      {!checks(c).length && <p>No final checks available.</p>}
                      {checks(c).map((q, i) => (
                        <details key={i} open={needs(q)}>
                          <summary>
                            <b className={needs(q) ? 'needs' : ''}>{String(q.status)}</b> {q.text}
                          </summary>
                          {typeof q.assigned === 'string' && q.assigned && (
                            <Markdown value={'Draft sources  ' + q.assigned} />
                          )}
                          <Markdown value={q.reason} />
                          {q.previous && typeof q.previous.text==='string' && (
                            <details><summary>Before correction · {String(q.previous.status)}</summary>
                            <p>{q.previous.text}</p>
                            {typeof q.previous.reason==='string' && <Markdown value={q.previous.reason}/>}</details>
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
