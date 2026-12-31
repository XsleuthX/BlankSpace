import { AgentLog } from './AgentLog'
import { changedLines } from './revisions'
import { CitedText } from './CitedText'
import type { Exchange } from './conversation'

export function ResearchCompare({ original, proposal }: { original: Exchange; proposal?: Exchange }) {
  function result(item: Exchange, other?: Exchange) {
    return (
      <>
        <div className="rs-answer">
          {other ? (
            changedLines(item, other).map(({ line, changed }, i) => (
              <div key={i} className={changed ? 'lineChanged' : ''}>
                <CitedText value={line || '\u00a0'} links={item.links} />
              </div>
            ))
          ) : (
            <CitedText value={item.answer} links={item.links} />
          )}
        </div>
        {!!item.sources.length && (
          <details>
            <summary>Source labels</summary>
            <div>{item.sources.join('\n')}</div>
          </details>
        )}
        {!!item.links?.length && (
          <details>
            <summary>Web sources ({item.links.length})</summary>
            {item.links.map((s, i) => (
              <a key={i} href={s.url} className="rv-link" target="_blank" rel="noreferrer">
                [W{i + 1}] {s.title}
              </a>
            ))}
          </details>
        )}
      </>
    )
  }
  return (
    <section className="rs-compare">
      <div className="rs-caption">Refining · {original.originalQuestion || original.question}</div>
      {proposal ? (
        <>
          <details className="oldVersion">
            <summary>Original result · removed or changed lines</summary>
            {result(original, proposal)}
          </details>
          <h4>Proposed revision</h4>
          <div className="rs-caption">
            {proposal.question} · {proposal.model}
          </div>
          {proposal.issues?.map((issue, i) => (
            <p key={i}>{issue}</p>
          ))}
          {proposal.agent && <AgentLog report={proposal.agent} links={proposal.links || []} />}
          {result(proposal, original)}
          <p className="rs-caption">
            Highlighted lines are new or changed. Check citations against the sources. Approval saves a
            new chat version. Existing pages stay intact.
          </p>
        </>
      ) : (
        result(original)
      )}
    </section>
  )
}
