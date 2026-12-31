import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { connect, review, type Snapshot, type Request } from './bridge'
import { fmt, type Board } from './model'
import './bridge.css'

export type Reader = { request: Request; step: boolean; page: string }
export function BridgePanel({
  reader,
  board,
  shared,
  close,
  apply,
}: {
  reader: Reader
  board: Board
  shared: boolean
  close: () => void
  apply: (s: Snapshot, ids: string[], timeline: boolean) => void
}) {
  const [snapshot, display] = useState<Snapshot>()
  const [message, report] = useState('')
  const [attempt, retry] = useState(0)
  const [timeline, build] = useState(false)
  const [skip, setSkip] = useState<string[]>([])
  const q = reader.request
  useEffect(() => {
    let active = true
    try {
      const stop = connect(q, (s, error) => {
        if (!active) return
        if (error) report(error)
        else if (s) display(s)
        else close()
      })
      return () => {
        active = false
        stop()
      }
    } catch (e) {
      report((e as Error).message)
    }
  }, [attempt, reader])
  if (!snapshot)
    return (
      <>
        <h3>{message ? 'Connection paused' : 'Continue in Transcriber'}</h3>
        <p role="status">
          {message ||
            'Keep the project open in this browser. Sign in to Transcriber if asked, then choose the recording in the new window.'}
        </p>
        {message && (
          <button
            className="primary"
            onClick={() => {
              report('')
              retry(attempt + 1)
            }}
          >
            <RefreshCw />
            Try again
          </button>
        )}
        <button className="control" onClick={close}>
          Cancel
        </button>
      </>
    )
  const entries = review(board, snapshot, q)
  const usable = (state: string) => ['New', 'Source changed', 'Linked'].includes(state)
  const selected = entries.filter((x) => usable(x.state) && !skip.includes(x.key))
  const n = selected.filter((x) => x.state !== 'Linked').length
  return (
    <>
      <div className="readerHead">
        <b>{snapshot.title}</b>
        <p>
          {snapshot.label} · Track {snapshot.track} ·{' '}
          {snapshot.revision ? 'Revision ' + snapshot.revision : 'Local project'}
        </p>
      </div>
      <p>
        {shared ? 'This page is shared. Other editors can see and export the quotes you apply. ' : ' '}
        Existing quotes keep their position and notes. Locked, missing or locally edited quotes stay
        untouched.
      </p>
      <div className="readerRows">
        {entries.map(({ key, state, line, c }) => {
          const enabled = usable(state)
          return (
            <label key={key}>
              <input
                type="checkbox"
                disabled={!enabled}
                checked={enabled && !skip.includes(key)}
                onChange={() =>
                  setSkip(skip.includes(key) ? skip.filter((id) => id !== key) : [...skip, key])
                }
              />
              <span>
                <b>{state}</b> · {fmt(line?.start ?? c?.start)} ·{' '}
                {line?.speaker || c?.speaker || 'Quote'}
                {c && line && state !== 'Linked' && (
                  <small>
                    On board · {fmt(c.start)} – {fmt(c.end)} · {c.speaker} {c.body}
                  </small>
                )}
                <span>
                  {line ? fmt(line.start) + ' – ' + fmt(line.end) + '  ' + line.text : c?.body}
                </span>
              </span>
            </label>
          )
        })}
      </div>
      {q.mode === 'read' && !reader.step && (
        <label className="readerCheck">
          <input type="checkbox" checked={timeline} onChange={(e) => build(e.target.checked)} /> Also
          create a timeline from these quotes
        </label>
      )}
      <div className="readerActions">
        <button className="control" onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={!selected.length}
          onClick={() =>
            apply(
              snapshot,
              selected.map((x) => x.key),
              timeline,
            )
          }
        >
          <ExternalLink size={16} />
          {reader.step
            ? 'Use ' + selected.length + ' in workflow'
            : n
              ? 'Apply ' + n + (n === 1 ? ' change' : ' changes')
              : timeline
                ? 'Build timeline'
                : 'Show linked quotes'}
        </button>
      </div>
    </>
  )
}
