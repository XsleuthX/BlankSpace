import type { Clip } from './assembly'
import { fmt } from './model'
export function cutChanges(before: Clip[], after: Clip[]) {
  const matches = after.map((c) =>
    before.findIndex((b) => b.source === c.source && b.start === c.start && b.end === c.end),
  )
  const removed = before.flatMap((_, i) => (matches.includes(i) ? [] : [i + 1]))
  const trimmed: string[] = []
  const added: number[] = [],
    moved: string[] = [],
    edited: number[] = []
  matches.forEach((j, i) => {
    if (j < 0) {
      const clip = after[i]
      const k = removed.findIndex((n) => {
        const prev = before[n - 1]
        return prev.source === clip.source && prev.start <= clip.end && prev.end >= clip.start
      })
      if (k < 0) added.push(i + 1)
      else {
        const from = removed.splice(k, 1)[0]
        const prev = before[from - 1]
        trimmed.push(
          from +
            ' → ' +
            (i + 1) +
            ' (' +
            fmt(prev.sout - prev.sin) +
            ' → ' +
            fmt(clip.sout - clip.sin) +
            ')',
        )
      }
    } else {
      if (j !== i) moved.push(j + 1 + ' → ' + (i + 1))
      if (before[j].title !== after[i].title || before[j].why !== after[i].why) edited.push(i + 1)
    }
  })
  return {
    added,
    removed,
    moved,
    edited,
    trimmed,
    unchanged: !(trimmed.length + added.length + removed.length + moved.length + edited.length),
  }
}
export function ChangeList({
  before,
  after,
  first,
  label = 'Current Story',
}: {
  before: Clip[]
  after?: Clip[]
  first?: number
  label?: string
}) {
  const duration = (clips: Clip[]) => fmt(clips.reduce((n, c) => n + c.sout - c.sin, 0))
  const diff = after && cutChanges(before, after)
  return (
    <div className="cutDiff">
      <b>
        {label}
        {first != null ? ' · rows ' + (first + 1) + '–' + (first + before.length) : ''} ·{' '}
        {duration(before)}
        {after ? ' → ' + duration(after) : ''}
      </b>
      {diff && (
        <div>
          {[
            diff.trimmed.length ? 'Retimed ' + diff.trimmed.join(', ') : '',
            diff.added.length ? 'Added ' + diff.added.join(', ') : '',
            diff.removed.length ? 'Removed ' + diff.removed.join(', ') : '',
            diff.moved.length ? 'Moved ' + diff.moved.join(', ') : '',
            diff.edited.length ? 'Retitled or annotated ' + diff.edited.join(', ') : '',
            diff.unchanged ? 'No changes' : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
      )}
      <details>
        <summary>View {before.length} original clips</summary>
        {before.map((c, i) => (
          <section key={i}>
            <b>
              {i + 1}. {c.title}
            </b>
            <small>
              {c.label} · {c.speaker} · {fmt(c.sin)} – {fmt(c.sout)}
            </small>
            <p>{c.text}</p>
            <small>{c.why}</small>
          </section>
        ))}
      </details>
    </div>
  )
}
