import { web } from './model'
import type { Edition } from './edition'
import { spoken, type Finding } from './editorial'
import type { WebLink } from './personal.mjs'
import './editorialDesk.css'

function list<T>(items: T[] | undefined): T[] {
  return Array.isArray(items) ? items.filter((v) => v && typeof v === 'object') : []
}
function Source({ item }: { item: WebLink }) {
  const href = web(item?.url)
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {String(item.title || new URL(href).hostname)} ↗
    </a>
  )
}
export function EditorialDesk({
  edition,
  findings = [],
  links = [],
  focus,
}: {
  edition?: Edition
  findings?: Finding[]
  links?: WebLink[]
  focus?: (filter: string) => void
}) {
  if (!edition || !Array.isArray(edition.scenes)) return null
  const e = edition,
    scenes = list(e.scenes),
    media = list(e.media),
    unused = list(e.unused),
    removed = list(e.removed),
    added = list(e.added)
  const pending = findings.filter((q) => q.status !== 'Match' && q.status !== 'Cue')
  const voice = pending.filter((q) => spoken.test(q.role || ''))
  const critical = pending.filter((q) => q.pageIssue || q.status === 'Conflict')
  function unresolved(title: string, items: Finding[], filter: string) {
    return (
      <details>
        <summary>
          {title} · {items.length}
        </summary>
        {focus && !!items.length && (
          <button type="button" onClick={() => focus(filter)}>
            Inspect sources →
          </button>
        )}
        {items.length === 0 && <p>No flagged lines in this category.</p>}
        {items.map((q) => (
          <div className="edRow" key={String(q.id)}>
            <strong>
              {String(q.id)} ·{' '}
              {String(scenes.find((s) => s.chapter === q.chapter)?.time || q.role || '')} ·{' '}
              {String(q.status)}
            </strong>
            <div>{String(q.text)}</div>
            <p>{String(q.pageIssue || q.reason).replace(/\[W\d+\](?:\([^)]+\))?/g, '')}</p>
            {Array.isArray(q.refs) &&
              q.refs.map((n) => links[n - 1] && <Source key={n} item={links[n - 1]} />)}
          </div>
        ))}
      </details>
    )
  }
  return (
    <section aria-label="Editorial review dashboard" className="editionBox">
      <header>
        <strong>Editorial review</strong>
        <span>{String(e.state)}</span>
      </header>
      <div className="edStats">
        {[
          [e.voice, 'Presenter'],
          [e.pages, 'PDF pages'],
          [e.conflict, 'Holds'],
          [e.open, 'All flags'],
        ].map(([n, label]) => (
          <div key={String(label)}>
            <b>{String(n)}</b>
            {String(label)}
          </div>
        ))}
      </div>
      <p>
        At generation · {String(e.local)} production cues handled locally. Check archive rights, guest
        answers and the timed read before recording.
      </p>
      {!!e.local && (
        <p>
          {list(e.routes)
            .map((row) => String(row.route) + ' · ' + String(row.count))
            .join(' / ')}
        </p>
      )}
      {unresolved('Presenter review', voice, 'Presenter review')}
      {unresolved('PDF pages and holds', critical, 'PDF pages and holds')}
      <details>
        <summary>
          {e.previousCount ? 'Scene changes' : 'Scene checks'} · {scenes.length}
        </summary>
        {scenes.map((s) => (
          <div className="edRow" key={String(s.chapter)}>
            <strong>
              {String(s.time)} · {e.previousCount ? String(s.change) + ' · ' : ''}
              {String(s.pending)} flagged
            </strong>
            {s.previous && s.previous !== s.title ? (
              <div className="edOld">{String(s.previous)} →</div>
            ) : null}
            <div>{String(s.title)}</div>
            {Number(s.over) > 0 && <strong>Trim ~{Number(s.over)}s</strong>}
          </div>
        ))}
        {Array.isArray(e.omitted) && e.omitted.length > 0 && (
          <p>Earlier titles absent or renamed · {e.omitted.map(String).join(' · ')}</p>
        )}
      </details>
      <details>
        <summary>Media by scene · {media.length}</summary>
        <p>
          Scene numbers show direct citations. Suggested scenes use keyword overlap. Inspect each lead
          before use.
        </p>
        {media.map((m, i) => (
          <div key={i} className="edRow">
            <strong>
              {String(m.format)} ·{' '}
              {Array.isArray(m.chapters) && m.chapters.length
                ? 'Scene ' + m.chapters.map(String).join(', ')
                : m.topic
                  ? 'Suggested scene ' + String(m.topic)
                  : 'Check relevance'}{' '}
              · {m.seen ? 'Found this run' : 'Carried over'}
            </strong>
            <Source item={m} />
          </div>
        ))}
      </details>
      {[
        [removed, 'Dropped sources'],
        [added, 'Added sources'],
        [unused, 'Unused media leads'],
      ].map(
        ([items, label]) =>
          Array.isArray(items) &&
          !!items.length && (
            <details key={String(label)}>
              <summary>
                {String(label)} · {items.length}
              </summary>
              {items.map((l, i) => (
                <Source key={i} item={l} />
              ))}
            </details>
          ),
      )}
      {Array.isArray(e.failure) &&
        e.failure.map((msg, i) => (
          <p key={i} className="edWarn">
            {String(msg)}
          </p>
        ))}
    </section>
  )
}
