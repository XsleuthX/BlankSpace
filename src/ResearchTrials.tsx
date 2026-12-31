import { useState } from 'react'
import { researchModels } from './personal.mjs'
import { type Trial, evidenceCounts } from './researchTrials'
import { ResearchText } from './CitedText'

const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's')

export function ResearchTrials({
  trials,
  keep,
  close,
  error,
  busy,
}: {
  trials: Trial[]
  keep: (trial: Trial) => void
  close: () => void
  error: string
  busy: boolean
}) {
  const [index, select] = useState(() =>
    Math.max(
      0,
      trials.findIndex((t) => 'turn' in t),
    ),
  )
  const chosen = trials[index]
  const turn = 'turn' in chosen ? chosen.turn : undefined
  const counts = turn && evidenceCounts(turn)
  return (
    <>
      <div className="trialButtons">
        {trials.map((t, i) => {
          const counts = 'turn' in t && evidenceCounts(t.turn)
          return (
            <button key={t.model} aria-pressed={i === index} onClick={() => select(i)}>
              <b>{researchModels[t.model]}</b>
              <span>
                {counts
                  ? count(counts.topics, 'topic') + ' · ' + count(counts.urls, 'link')
                  : 'No result'}{' '}
                · {t.seconds}s
              </span>
            </button>
          )
        })}
      </div>
      <div className="rs-log trialBody" key={index} role="region" aria-label="Model comparison">
        {turn && counts ? (
          <>
            <div className="rs-caption">
              {count(counts.hosts, 'host')} · {count(counts.formats.PDF, 'PDF')} ·{' '}
              {count(counts.formats.Image, 'image')} · {counts.formats.YouTube} YouTube
            </div>
            <details>
              <summary>{count(counts.uncited.length, 'topic')} without web citations</summary>
              <div>{counts.uncited.join('\n') || 'All topics contain a web citation.'}</div>
            </details>
            <p className="rs-caption">
              Check if sources support the claims. More links alone don’t show accuracy. Look for missing
              evidence, dates and alternative explanations.
            </p>
            <div className="rs-question">{turn.question}</div>
            <div className="rs-answer">
              <ResearchText value={turn.answer} links={turn.links} />
            </div>
            <details>
              <summary>Web sources</summary>
              {turn.links?.map((l, i) => (
                <a className="rv-link" key={i} target="_blank" rel="noreferrer" href={l.url}>
                  [W{i + 1}] {l.title}
                </a>
              ))}
            </details>
            {turn.sources.length > 0 && (
              <details>
                <summary>Project sources</summary>
                <div>{turn.sources.join('\n')}</div>
              </details>
            )}
          </>
        ) : (
          <p role="alert">{'error' in chosen ? chosen.error : 'No response.'}</p>
        )}
      </div>
      <div className="rs-status">
        Keep one reply in chat, then choose Create page. Other drafts will close.
      </div>
      {error && (
        <div role="alert" className="rs-alert">
          {error}
        </div>
      )}
      <div className="rs-send">
        <button onClick={close} disabled={busy}>
          Discard
        </button>
        {turn && (
          <button className="primary" disabled={busy} onClick={() => keep(chosen)}>
            Keep {researchModels[chosen.model]}
          </button>
        )}
      </div>
    </>
  )
}
