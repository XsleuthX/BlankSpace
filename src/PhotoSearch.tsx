import { useEffect, useRef, useState } from 'react'
import { findPhotos } from './photoResearch'
import type { WebLink } from './personal.mjs'
export type AttachPhotos = (q: string, photos: WebLink[]) => void
export function PhotoSearch({
  attach,
  close,
  anchor,
}: {
  attach: AttachPhotos
  close: () => void
  anchor: string
}) {
  const [q, write] = useState(''),
    [last, ran] = useState('')
  const [hits, set] = useState<WebLink[]>([]),
    [selected, pick] = useState<WebLink[]>([])
  const [busy, wait] = useState(false),
    [error, tell] = useState('')
  const task = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      task.current?.abort()
    },
    [],
  )
  async function search() {
    if (!q.trim() || busy) return
    const c = new AbortController()
    task.current = c
    wait(true)
    tell('')
    set([])
    pick([])
    ran(q.trim())
    try {
      const list = await findPhotos(q, c.signal)
      if (!c.signal.aborted) {
        set(list)
        if (!list.length) tell('No images found. Try shorter keywords.')
      }
    } catch (e) {
      if (!c.signal.aborted)
        tell(
          e instanceof Error && e.message.startsWith('Use short')
            ? e.message
            : 'Could not reach Openverse. Try again later.',
        )
    } finally {
      if (!c.signal.aborted) wait(false)
    }
  }
  return (
    <div className="photoSearch">
      <div className="rs-caption">
        Only these keywords go to Openverse for search. Check each source and its licence before reuse.
      </div>
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          void search()
        }}
      >
        <input
          aria-label="Public image keywords"
          value={q}
          maxLength={140}
          onChange={(e) => write(e.target.value)}
          placeholder="Changi Airport, Singapore"
          disabled={busy}
        />
        <button type="submit" className="primary" disabled={!q.trim() || busy}>
          {busy ? 'Searching…' : 'Search'}
        </button>
      </form>
      {!!hits.length && (
        <div className="photoResults">
          {hits.map((l) => (
            <div key={l.url}>
              <button
                aria-pressed={selected.includes(l)}
                disabled={selected.length === 8 && !selected.includes(l)}
                onClick={() =>
                  pick(selected.includes(l) ? selected.filter((a) => a !== l) : [...selected, l])
                }
              >
                <img alt={l.title} loading="lazy" src={l.preview} referrerPolicy="no-referrer" />
                <b>
                  {selected.includes(l) ? '✓ ' : ''}
                  {l.title}
                </b>
              </button>
              <a
                title={(l.credit || '') + ' · ' + l.licence}
                href={l.url}
                target="_blank"
                rel="noreferrer"
              >
                {l.credit} · {l.licence}
              </a>
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="rs-caption">
        Add as a group {anchor ? 'linked to ' + anchor.slice(0, 45) : 'on this canvas'}.
      </div>
      <div className="rs-send">
        <button onClick={close}>Back</button>
        <button
          className="primary"
          disabled={!selected.length}
          onClick={() => {
            try {
              attach(last, selected)
              close()
            } catch (e) {
              tell((e as Error).message)
            }
          }}
        >
          Add photos ({selected.length})
        </button>
      </div>
    </div>
  )
}
