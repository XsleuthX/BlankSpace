import { EditorialDesk } from './EditorialDesk'
import type { AgentReport } from './researchAgent'
import { annotate } from './researchBoard'
import { Markdown } from './Notes'
import type { WebLink } from './personal.mjs'

export function AgentLog({ report, links }: { report: AgentReport; links: WebLink[] }) {
  const c = report.coverage
  const failures = report.stages.filter((s) => s.outcome === 'Failed' || s.outcome === 'Partial')
  return (
    <>
      <EditorialDesk edition={report.edition} findings={report.findings} links={links} />
      {!!report.scriptChanges?.length && (
        <details className="agentLog">
          <summary>Review narration edits · {report.scriptChanges.length}</summary>
          {report.scriptChanges.map((c) => (
            <div key={c.clock}>
              <b>
                {c.clock} · {c.why}
              </b>
              <p>Before · {c.before}</p>
              <p>Proposed · {c.after}</p>
            </div>
          ))}
        </details>
      )}
      <details className="agentLog">
        <summary>
          Research log · {report.requests} requests{failures.length ? ' · Review gaps' : ''}
        </summary>
        <p>
          {report.elapsedSeconds != null && report.elapsedSeconds + 's elapsed · '}
          {c.hosts} source hosts on board
          {c.scenes
            ? ' · ' +
              Math.floor(c.seconds / 60) +
              ':' +
              String(c.seconds % 60).padStart(2, '0') +
              ' end time'
            : ''}
        </p>
        {report.delta && (
          <p>
            Compared with the selected draft · {report.delta.kept} records kept · {report.delta.added}{' '}
            added · {report.delta.removed} removed
          </p>
        )}
        {report.pacing && !!c.scenes && (
          <p>
            {Object.values(report.pacing).reduce((n, p) => n + p.pause + p.live, 0)}s reserved for
            pauses, interviews and action ·{' '}
            {Object.values(report.pacing).reduce((n, p) => n + p.over, 0)}s over individual scene budgets
          </p>
        )}
        {!!c.scenes && (
          <p>
            {c.documented}/{c.scenes} scenes with documentary sources · {c.narrated} with narration ·{' '}
            {c.pictures} with picture cues
          </p>
        )}
        <p>
          Search annotations identify sources. They do not establish that a source supports the claim.
        </p>
        {report.stages.map((s) => (
          <div className="agentStage" key={s.name}>
            <b>{s.name}</b>
            <span>{s.outcome === 'Skipped' && s.sources >= 2 ? 'Already covered' : s.outcome}</span>
            <small>
              {s.sources} cited · {s.seconds}s
            </small>
          </div>
        ))}
        {report.review && (
          <>
            <b>Editorial review</b>
            <Markdown value={annotate(report.review, links)} />
          </>
        )}
        {!!report.findings?.length && (
          <details>
            <summary>Final claim list · {report.findings.length} lines</summary>
            {report.findings.map((q) => (
              <div key={q.id}>
                <b>
                  {q.id} · {q.status}
                </b>{' '}
                {q.text}
                {q.previous && (
                  <p>
                    Rechecked edit · Previously {q.previous.status} — {q.previous.text}
                  </p>
                )}
                <Markdown value={annotate(q.reason, links)} />
              </div>
            ))}
          </details>
        )}
        {report.checks && (
          <details>
            <summary>Preliminary checks</summary>
            <Markdown value={annotate(report.checks, links)} />
          </details>
        )}
        <details>
          <summary>Original findings</summary>
          <Markdown value={annotate(report.evidence, links)} />
        </details>
      </details>
    </>
  )
}
