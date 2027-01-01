import { useEffect, useRef, useState } from 'react'
import { designs, libraryKey, modes, overview, type Direction } from './design'
import { paint, type Job } from './designer'
import { publicTerms } from './mediaScout'
import { web, type Board } from './model'
import { saveDesign } from './design'

export function DesignControls({
  d,
  set,
  vision,
}: {
  d: Direction
  set: (v: Direction) => void
  vision: boolean
}) {
  const [styles, refresh] = useState(designs)
  const [name, pick] = useState('')
  const [custom, edit] = useState(false)
  return (
    <div className="designer">
      <div className="rs-extra">
        {modes.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={mode === d.mode}
            onClick={() => set({ ...d, mode, visual: false })}
          >
            {mode}
          </button>
        ))}
      </div>
      <p>
        {d.mode === 'Quick'
          ? 'Compact design in one pass.'
          : d.mode === 'Creative'
            ? 'Choose a layout and card types for the brief. Repair planning gaps when needed.'
            : 'Review layout geometry, timing and evidence in a second pass.'}
      </p>
      {d.mode === 'Director' && vision && (
        <label>
          <input
            type="checkbox"
            checked={d.visual}
            onChange={(e) => set({ ...d, visual: e.target.checked })}
          />{' '}
          Send a diagram of this draft to the model for visual review. Includes titles and text, excludes
          asset files.
        </label>
      )}
      <details>
        <summary>Creative direction · {custom ? 'Custom' : d.style}</summary>
        <label>
          Art direction
          <select
            value={custom ? 'Custom' : d.style}
            onChange={(e) => {
              const v = e.target.value
              edit(v === 'Custom')
              set({ ...d, style: v === 'Custom' ? '' : v })
            }}
          >
            {[
              'Automatic',
              'Minimalist',
              'Editorial',
              'Cinematic',
              'Investigative',
              'Visual scrapbook',
              'Data-driven',
              'Custom',
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {custom && (
          <input
            type="text"
            placeholder="Describe the look and reading order"
            maxLength={300}
            value={d.style}
            onChange={(e) => set({ ...d, style: e.target.value })}
          />
        )}
        <label>
          Local design reference
          <select
            value={name}
            onChange={(e) => {
              const v = e.target.value
              pick(v)
              set({ ...d, reference: v ? styles[v] : undefined })
            }}
          >
            <option value="">None</option>
            {Object.keys(styles).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {name ? (
          <button
            type="button"
            onClick={() => {
              if (!confirm('Remove this design reference?')) return
              const next = designs()
              delete next[name]
              localStorage.setItem(libraryKey, JSON.stringify(next))
              refresh(next)
              pick('')
              set({ ...d, reference: undefined })
            }}
          >
            Remove reference
          </button>
        ) : (
          <p>
            Right-click blank space on any board to save its design. Text, media and project names stay out of
            the style reference.
          </p>
        )}
      </details>
    </div>
  )
}

export function SearchDetails({
  row,
  change,
}: {
  row: { format: string; alternate?: string[]; page?: { url: string }; inspect?: boolean }
  change: (patch: Partial<Job>) => void
}) {
  if (row.format === 'PDF' && row.page)
    return (
      <label>
        <input
          type="checkbox"
          checked={!!row.inspect}
          onChange={(e) => change({ inspect: e.target.checked })}
        />{' '}
        Check PDF header at {row.page.url} · direct public request
      </label>
    )
  if (row.format !== 'Image') return null
  return (
    <>
      <details open={!!row.alternate?.length}>
        <summary>Fallback terms · optional</summary>
        {[0, 1].map((i) => (
          <input
            key={i}
            type="text"
            placeholder={i ? 'Short keywords' : 'Local language keywords'}
            aria-label={'Fallback ' + (i + 1)}
            maxLength={65}
            value={row.alternate?.[i] || ''}
            onChange={(e) => {
              const a = [row.alternate?.[0] || '', row.alternate?.[1] || '']
              a[i] = e.target.value
              change({ alternate: a })
            }}
          />
        ))}
      </details>
      {row.page && (
        <label>
          <input
            type="checkbox"
            checked={!!row.inspect}
            onChange={(e) => change({ inspect: e.target.checked })}
          />{' '}
          Check images at {row.page.url} · direct public request if allowed
        </label>
      )}
    </>
  )
}

export function PublicJobs({ jobs, finish }: { jobs: Job[]; finish: (jobs: Job[]) => void }) {
  const [rows, update] = useState(jobs)
  return (
    <section
      className="ask dock research expanded"
      aria-label="Public media searches"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="planReview">
        <header>
          <strong>Review public searches</strong>
        </header>
        <div className="planBody">
          <p>
            These phrases came from the draft. Remove private details before searching. Clear any line to skip
            it. Images use Wikimedia Commons, Wikipedia and Openverse with up to two fallback phrases. Video
            and PDF searches may use your provider. Publisher checks are optional.
          </p>
          <div className="rs-scout designer">
            {rows.map((r, i) => (
              <div key={r.id}>
                <label>
                  {r.format}
                  {r.extra ? ' · optional reference' : ''}
                  <input
                    type="text"
                    maxLength={100}
                    value={r.query}
                    onChange={(e) =>
                      update(
                        rows.map((v) =>
                          v === r ? { ...r, query: e.target.value, alternate: [], inspect: false } : v,
                        ),
                      )
                    }
                  />
                  {r.query && !publicTerms(r.query) && <small>Skipped · use a short public topic.</small>}
                </label>
                {r.format === 'Image' &&
                  /dawn|morning|sunrise|night|sunset|dusk|evening|sáng|bình minh|早晨|đêm|夜/i.test(
                    r.query,
                  ) && (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!r.contextual}
                        onChange={(e) =>
                          update(rows.map((v) => (v === r ? { ...r, contextual: e.target.checked } : v)))
                        }
                      />
                      Allow a separate reference if the time of day is unknown
                    </label>
                  )}
                <SearchDetails
                  row={r}
                  change={(patch) => update(rows.map((v) => (v === r ? { ...r, ...patch } : v)))}
                />
              </div>
            ))}
          </div>
          <div className="rs-extra">
            <button type="button" onClick={() => finish([])}>
              Skip media
            </button>
            <button
              type="button"
              aria-pressed="true"
              onClick={() => finish(rows.filter((r) => publicTerms(r.query)))}
            >
              Search approved terms
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

type Score = {
  model: string
  seconds: number
  cards: number
  types: number
  wires: number
  media: number
  flags: number
}
const runsKey = 'blankspace.benchmarks.v4'
function scores(): Score[] {
  try {
    const x = JSON.parse(localStorage.getItem(runsKey) || '[]')
    return Array.isArray(x)
      ? x.filter(
          (v) =>
            v &&
            typeof v.model === 'string' &&
            ['cards', 'seconds', 'media', 'flags', 'types', 'wires'].every((k) => Number.isFinite(v[k])),
        )
      : []
  } catch {
    return []
  }
}
export function DesignPreview({
  board,
  model,
  ms,
  flags,
}: {
  board: Board
  model: string
  ms?: number
  flags: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) paint(ref.current, board)
  }, [board])
  const [runs, show] = useState(scores)
  const m = overview(board)
  const group = board.cards.find((c) => c.kind === 'group')
  const now = {
    model,
    seconds: Math.round((ms || 0) / 100) / 10,
    cards: board.cards.length,
    types: m.types.length,
    wires: m.wires,
    media: board.cards.filter((c) =>
      ['Photo loaded', 'Thumbnail loaded', 'PDF header checked'].includes(String(c.meta?.assetState)),
    ).length,
    flags,
  }
  function keep(rows: Score[]) {
    try {
      localStorage.setItem(runsKey, JSON.stringify(rows))
      show(rows)
    } catch {
      alert('Could not save results locally.')
    }
  }
  return (
    <div className="designer">
      <p>{String(group?.meta?.concept || '')}</p>
      <canvas
        ref={ref}
        aria-label="Layout diagram"
        style={{
          width: '100%',
          height: 'auto',
          maxHeight: 280,
          objectFit: 'contain',
          borderRadius: 10,
          background: '#f4f5f8',
        }}
      />
      <div className="rs-extra">
        <button type="button" onClick={() => saveDesign(board)}>
          Save design reference
        </button>
      </div>
      {now.media > 0 && (
        <details>
          <summary>Visual references · {now.media}</summary>
          {board.cards
            .filter((c) => c.meta?.assetState)
            .map((c) => (
              <div key={c.id} className="planAssets completion">
                {c.kind === 'image' && web(c.url) && (
                  <img loading="lazy" referrerPolicy="no-referrer" src={web(c.url)} alt={c.title} />
                )}
                <a href={web(c.meta?.sourcePage || c.url)} rel="noreferrer" target="_blank">
                  {c.title} ↗
                </a>
                <small>
                  {String(c.meta?.assetState)} · {String(c.meta?.credit || 'Check creator')} ·{' '}
                  {String(c.meta?.licence || 'Check usage rights')}
                </small>
              </div>
            ))}
        </details>
      )}
      {!!ms && (
        <details>
          <summary>
            Compare runs · {model} · {now.seconds}s
          </summary>
          <p>
            Time excludes review pauses for public searches. Compare the same prompt and settings. Media
            counts loaded previews or PDF headers, not permissions or playback.
          </p>
          {[now, ...runs].map((x, i) => (
            <p key={i}>
              <b>
                {i ? '' : 'Current · '}
                {x.model} · {x.seconds}s
              </b>
              <br />
              {x.cards} cards · {x.types} types · {x.wires} wires · {x.media} media · {x.flags} checks
            </p>
          ))}
          <div className="rs-extra">
            <button type="button" onClick={() => keep([now, ...runs].slice(0, 12))}>
              Save metrics locally
            </button>
            {!!runs.length && (
              <button type="button" onClick={() => keep([])}>
                Clear metrics
              </button>
            )}
          </div>
        </details>
      )}
    </div>
  )
}
