import { useEffect, useMemo, useRef, useState } from 'react'
import { type Board, type Card, web } from './model'
import {
  applyChanges,
  canRepack,
  findChanges,
  planInput,
  plannedRows,
  repairRows,
  type Change,
  type Repair,
} from './completion'
import { publicTerms } from './mediaScout'
import { type Ask } from './scouting'
import { SearchDetails } from './DesignControls'
import { paint } from './designer'
function Diagram({ board }: { board: Board }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) paint(ref.current, board)
  }, [board])
  return (
    <canvas
      aria-label="Reflow preview"
      ref={ref}
      style={{ width: '100%', maxHeight: 200, objectFit: 'contain' }}
    />
  )
}
export function CompleteBoard({
  board,
  chosen,
  close,
  apply,
  ask,
  provider,
  initial,
}: {
  board: Board
  chosen: Card[]
  close: () => void
  apply: (b: Board) => void
  ask?: Ask
  provider: string
  initial: string
}) {
  const [selection, scope] = useState(!!chosen.length)
  const [rows, setRows] = useState(() => repairRows(board, chosen))
  const [selected, choose] = useState<string[]>([])
  const [prompt, edit] = useState(initial)
  const [layout, setLayout] = useState(false)
  const [review, preview] = useState<Change[]>()
  const [pending, busy] = useState('')
  const [error, report] = useState('')
  const [skip, omit] = useState<string[]>([])
  const [misses, miss] = useState<Repair[]>([])
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  const picked = rows.filter((x) => selected.includes(x.id))
  const paid = picked.filter((x) => x.format !== 'Image').length
  const valid = picked.every((r) => publicTerms(r.query)) && (!paid || ask) && picked.length <= 12
  const changes = review?.filter((c) => !skip.includes(c.row.id))
  const draft = useMemo(() => {
    if (!review) return
    try {
      return applyChanges(
        board,
        review.filter((c) => !skip.includes(c.row.id)),
        layout,
      )
    } catch {
      return undefined
    }
  }, [board, review, skip, layout])
  function reset(only: boolean) {
    setLayout(false)
    scope(only)
    setRows(repairRows(board, only ? chosen : []))
    choose([])
    report('')
    preview(undefined)
  }
  async function run(plan: boolean) {
    if (task.current) return
    const controller = (task.current = new AbortController())
    const signal = controller.signal
    busy(plan ? 'Planning searches…' : 'Looking for relevant sources and checking previews…')
    report('')
    try {
      if (plan && ask) {
        const result = await ask(planInput(rows, prompt), signal)
        signal.throwIfAborted()
        const next = plannedRows(rows, result.answer)
        if (!next.length) throw Error('No applicable searches. Pick cards manually.')
        setRows([...next, ...rows.filter((x) => !next.some((a) => a.id === x.id))])
        choose(next.slice(0, 12).map((r) => r.id))
      } else {
        const found = await findChanges(
          board,
          picked,
          ask ||
            (() => {
              throw Error('Connect a provider')
            }),
          signal,
        )
        signal.throwIfAborted()
        omit([])
        miss(picked.filter((r) => !found.some((c) => c.row.id === r.id)))
        preview(found)
      }
    } catch (e) {
      if (!signal.aborted)
        report(
          e instanceof SyntaxError
            ? 'Could not read the AI plan. Your selections are unchanged.'
            : e instanceof Error
              ? e.message
              : 'Search unavailable.',
        )
    } finally {
      if (task.current === controller) {
        task.current = null
        busy('')
      }
    }
  }
  return (
    <section
      className="ask dock research expanded"
      aria-label="Complete this board"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="planReview">
        <header>
          <strong>Complete this board</strong>
          <button type="button" onClick={close}>
            Close
          </button>
        </header>
        <div className="planBody designer completion">
          {pending ? (
            <p role="status">{pending}</p>
          ) : review ? (
            <div>
              <b>Review changes · {changes?.length} selected</b>
              <p>
                Check the subject and usage rights. A preview cannot confirm video playback or a claim.
                Unmatched slots stay open.
              </p>
              {review.map(({ row, link }) => (
                <div className="rs-scout" key={row.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!skip.includes(row.id)}
                      onChange={(e) =>
                        omit(e.target.checked ? skip.filter((x) => x !== row.id) : [...skip, row.id])
                      }
                    />
                    {row.label}
                  </label>
                  {'state' in link && (
                    <>
                      {(link.state === 'Photo loaded' || link.state === 'Thumbnail loaded') && (
                        <img alt={link.title} referrerPolicy="no-referrer" src={link.preview || link.url} />
                      )}
                      <small>
                        {link.state} · {link.credit || 'Check credit'} · {link.licence || 'Check rights'}
                      </small>
                    </>
                  )}
                  <a
                    href={web(('publisher' in link && link.publisher) || link.url)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {link.title} ↗
                  </a>
                </div>
              ))}
              {misses.map((r) => (
                <p key={r.id}>No new match · {r.query}</p>
              ))}
              {layout && draft && (
                <>
                  <p>Reflow all groups and replace existing wire routes.</p>
                  <Diagram board={draft} />
                </>
              )}
            </div>
          ) : (
            <>
              <p>
                Choose up to 12 searches. Script, times and current media stay intact. Review public terms and
                remove private details. You can undo the whole batch.
              </p>
              {!!chosen.length && (
                <label>
                  <input type="checkbox" checked={selection} onChange={(e) => reset(e.target.checked)} />{' '}
                  Selected cards only
                </label>
              )}
              {!ask && (
                <p>
                  Image search works without a key. Connect a model for AI suggestions, video, PDF and
                  evidence searches.
                </p>
              )}
              {ask && rows.length > 0 && (
                <details open={!!initial}>
                  <summary>Plan with {provider}</summary>
                  <input
                    type="text"
                    aria-label="Completion request"
                    value={prompt}
                    maxLength={550}
                    onChange={(e) => edit(e.target.value)}
                    placeholder="Find lake footage and references for the workshop"
                  />
                  <p>
                    One model request sends this instruction and the listed titles and search text. No files
                    or chat history. Review terms before any search.
                  </p>
                  <button disabled={!prompt.trim()} onClick={() => run(true)}>
                    Suggest searches
                  </button>
                </details>
              )}
              <div className="rs-extra">
                {(['Image', 'YouTube', 'PDF', 'Evidence'] as const).map(
                  (f) =>
                    rows.some((r) => r.format === f) && (
                      <button
                        key={f}
                        onClick={() =>
                          choose(
                            rows
                              .filter((x) => x.format === f)
                              .slice(0, 12)
                              .map((x) => x.id),
                          )
                        }
                      >
                        {f} only
                      </button>
                    ),
                )}
                {!!selected.length && <button onClick={() => choose([])}>Clear selection</button>}
              </div>
              {!selection && canRepack(board) && (
                <label>
                  <input type="checkbox" checked={layout} onChange={(e) => setLayout(e.target.checked)} />{' '}
                  Reflow all groups and wires
                </label>
              )}
              {!rows.length && (
                <p>No open slots here. Select an unlocked claim, note, question, empty shot or media card.</p>
              )}
              {rows.map((r) => {
                const change = (patch: Partial<Repair>) =>
                  setRows(rows.map((v) => (r === v ? { ...r, ...patch } : v)))
                return (
                  <div key={r.id} className="rs-scout">
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={(e) =>
                          choose(e.target.checked ? [...selected, r.id] : selected.filter((x) => x !== r.id))
                        }
                      />
                      <b>{r.format}</b> · {r.label}
                    </label>
                    <input
                      type="text"
                      aria-label={'Search for ' + r.label}
                      maxLength={100}
                      value={r.query}
                      onChange={(e) => change({ query: e.target.value, alternate: [], inspect: false })}
                    />
                    {selected.includes(r.id) && <SearchDetails row={r} change={change} />}
                  </div>
                )
              })}
            </>
          )}
          {review && !draft && (
            <p role="alert">
              Cannot apply this selection. Deselect an unavailable or locked target and review again.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          {pending ? (
            <button onClick={() => task.current?.abort()}>Cancel</button>
          ) : review ? (
            <>
              <button onClick={() => preview(undefined)}>Back</button>
              <button
                className="primary"
                disabled={!draft || (!changes?.length && !layout)}
                onClick={() => {
                  try {
                    if (draft) apply(draft)
                  } catch (e) {
                    report(String(e))
                  }
                }}
              >
                Apply changes
              </button>
            </>
          ) : (
            <>
              <small>
                {selected.length > 12
                  ? 'Select at most 12'
                  : paid && !ask
                    ? 'Connect a provider for this search'
                    : !valid
                      ? 'Check your search terms'
                      : picked.length
                        ? 'Public terms · Wikimedia / Openverse · up to ' + paid + ' paid requests'
                        : 'Choose a search or layout'}
              </small>
              <button
                className="primary"
                disabled={!valid || (!picked.length && !layout)}
                onClick={() => run(false)}
              >
                {picked.length ? 'Search and review' : 'Preview layout'}
              </button>
            </>
          )}
        </footer>
      </div>
    </section>
  )
}
