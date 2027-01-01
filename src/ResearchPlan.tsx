import { AgentLog } from './AgentLog'
import { topicName } from './ResearchCards'
import { useState } from 'react'
import { Check, ChevronRight, FileSearch, Globe2, Layers, Play, X } from 'lucide-react'
import type { Brief } from './researchBrief'
import type { researchPlan } from './researchBoard'
import { web } from './model'
import { Markdown } from './Notes'

export function BriefFields({
  value,
  onChange,
  interactive,
}: {
  value: Brief
  onChange: (b: Brief) => void
  interactive?: boolean
}) {
  return (
    <div className="briefFields">
      <label>
        Assignment
        <input
          value={value.purpose}
          maxLength={125}
          onChange={(e) => onChange({ ...value, purpose: e.target.value })}
        />
      </label>
      <label>
        Audience
        <input
          value={value.audience}
          maxLength={125}
          onChange={(e) => onChange({ ...value, audience: e.target.value })}
        />
      </label>
      <label>
        Board layout
        <select
          value={value.layout || 'pages'}
          onChange={(e) => onChange({ ...value, layout: e.target.value })}
        >
          {interactive && <option value="interactive">Interactive canvas · editable nodes</option>}
          <option value="pages">Story map and pages</option>
          <option value="single">One-page canvas</option>
        </select>
      </label>
      <label>
        Depth
        <select value={value.depth} onChange={(e) => onChange({ ...value, depth: e.target.value })}>
          <option>Quick</option>
          <option>Standard</option>
          <option>Detailed</option>
        </select>
      </label>
      <label>
        Visuals &amp; documents
        <input
          maxLength={200}
          value={value.assets}
          onChange={(e) => onChange({ ...value, assets: e.target.value })}
        />
      </label>
      <label>
        Evidence to prioritise
        <input
          maxLength={320}
          value={value.evidence}
          onChange={(e) => onChange({ ...value, evidence: e.target.value })}
        />
      </label>
    </div>
  )
}
export type BoardPlan = ReturnType<typeof researchPlan>
type ReviewProps = {
  layout?: (single: boolean) => void
  plan: BoardPlan
  cancel: () => void
  revision?: number
  canReplace?: boolean
  defaultName: string
  approve: (destination: 'new' | 'append' | 'replace', name: string) => void
  refine?: () => void
  pending: boolean
  error: string
}
import { DesignPreview } from './DesignControls'
export function BoardReview({
  plan,
  layout,
  cancel,
  approve,
  refine,
  pending,
  error,
  revision,
  canReplace,
  defaultName,
}: ReviewProps) {
  const [dest, to] = useState<'new' | 'append' | 'replace'>(revision && revision > 1 ? 'new' : 'append')
  const [name, setName] = useState(defaultName)
  const [selected, pick] = useState(0)
  const { pages, scenes, links, issues, blockers } = plan
  const [ack, setAck] = useState('')
  const gate = JSON.stringify([blockers, plan.pages[0]?.id, dest])
  const incomplete = blockers.length > 0
  const board = pages[selected]
  const total = pages.reduce((n, b) => n + b.cards.length, 0)
  return (
    <section className="planReview" aria-label="Board preview">
      <header>
        <Layers size={19} />
        <strong>Review the board</strong>
        <button disabled={pending} aria-label="Close board preview" onClick={cancel}>
          <X size={18} />
        </button>
      </header>
      <div className="planBody">
        {incomplete && (
          <div className="qualityGate" role="alert">
            <strong>Draft needs review · {blockers.length}</strong>
            <p>Refine the result or keep an incomplete working copy.</p>
            {blockers.slice(0, 3).map((x) => (
              <p key={x}>{x}</p>
            ))}
            {blockers.length > 3 && (
              <details>
                <summary>All remaining checks</summary>
                {blockers.slice(3).map((x) => (
                  <p key={x}>{x}</p>
                ))}
              </details>
            )}
            <label>
              <input
                type="checkbox"
                checked={ack === gate}
                onChange={(e) => setAck(e.target.checked ? gate : '')}
              />{' '}
              I’ll resolve these issues in the draft
            </label>
          </div>
        )}
        {!!plan.checks?.length && (
          <details className="planAssets">
            <summary>Primary source review · {plan.checks.length}</summary>
            <p>Model assessment. Check the publisher and dates before use.</p>
            {plan.checks.map((c, i) => (
              <div key={i}>
                <b>{c.status}</b> · {c.text}
                {c.links.map((l, j) => (
                  <a key={j} rel="noreferrer" target="_blank" href={web(l.url)}>
                    {l.title} ↗
                  </a>
                ))}
              </div>
            ))}
          </details>
        )}
        {revision && revision > 1 ? (
          <div className="creativeFields">
            <label>
              Save revision to
              <select value={dest} onChange={(e) => to(e.target.value as typeof dest)}>
                <option value="new">New project</option>
                <option value="append">Current project · append pages</option>
                {canReplace && <option value="replace">Replace previous research</option>}
              </select>
            </label>
            {dest === 'new' && (
              <label>
                Revision project name
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            <small>
              {dest === 'replace'
                ? 'The previous pages, including manual edits, will move to Trash.'
                : dest === 'new'
                  ? 'Grouped with the original project. Only this research thread follows.'
                  : 'Keep both sets of pages in this project.'}
            </small>
          </div>
        ) : null}
        {layout && (
          <label className="planWhich">
            Canvas layout
            <select
              value={plan.single ? 'single' : 'pages'}
              onChange={(e) => {
                pick(0)
                layout(e.target.value === 'single')
              }}
            >
              <option value="single">
                {plan.composed || plan.hasComposition ? 'Interactive canvas' : 'One-page canvas'}
              </option>
              <option value="pages">Story map and pages</option>
            </select>
          </label>
        )}
        {plan.single && (
          <p>
            One editable canvas. Use Topics to zoom to a scene. An untouched starter page will be used when
            available.
          </p>
        )}
        {plan.composed && board?.cards.some((c) => c.meta?.boardLayout) && (
          <DesignPreview board={board} model={plan.designModel} ms={plan.designMs} flags={issues.length} />
        )}
        <div className="planNumbers">
          {pages.length} {pages.length === 1 ? 'page' : 'pages'} · {total} cards
          {scenes ? ' · ' + scenes + ' timed scenes' : ''}
        </div>
        {plan.composed && (
          <div className="planAssets">
            <b>Media check</b>
            {board.cards
              .filter((c) => ['image', 'video', 'pdf'].includes(c.kind) && c.meta?.researchSource)
              .map((c) => (
                <p key={c.id}>
                  {String(c.meta?.assetState || 'Link only')} · {c.title}
                </p>
              ))}
            <p>
              {board.cards.filter((c) => c.meta?.plannedAsset).length} empty production cues · Check playback,
              PDF access and rights before use.
            </p>
          </div>
        )}
        {plan.composed && (
          <details>
            <summary>
              {new Set(board.cards.map((c) => c.kind)).size} card types · {board.edges.length} connections
            </summary>
            <p>
              {[...new Set(board.cards.map((c) => c.kind))]
                .map((k) => board.cards.filter((c) => c.kind === k).length + ' ' + k)
                .join(' · ')}
            </p>
            {board.cards
              .filter((c) => c.kind === 'timeline')
              .map((c) => (
                <p key={c.id}>
                  {c.title} ·{' '}
                  {(Array.isArray(c.meta?.events) ? c.meta.events : [])
                    .map((e) => e.when.slice(0, 5) + ' ' + e.title)
                    .join(' · ')}
                </p>
              ))}
          </details>
        )}
        <div className="planCounts">
          {Object.entries(plan.summary).map(([k, v]) => (
            <span key={k}>
              {v} {k}
            </span>
          ))}
        </div>
        {plan.agent && <AgentLog report={plan.agent} links={plan.allLinks} />}
        {issues
          .filter((issue) => !blockers.includes(issue))
          .map((issue, i) => (
            <p className="planIssue" key={i}>
              {issue}
            </p>
          ))}
        <details>
          <summary>
            <FileSearch size={15} /> Evidence review · {links.length} citations
          </summary>
          <p>
            Links are leads. Open the original to check the claim, date and page. A source can be cited more
            than once.
          </p>
          {links.map((l, i) => (
            <a key={i} href={web(l.url)} target="_blank" rel="noreferrer">
              <Globe2 size={13} />
              {new URL(l.url).hostname} · {l.title.slice(0, 95)}
            </a>
          ))}
          {plan.gaps.map((p, i) => (
            <p key={i}>
              <b>Check · {p.sub || p.title}</b> — {p.body.slice(0, 120)}
            </p>
          ))}
        </details>
        <label className="planWhich">
          Preview page
          <select value={selected} onChange={(e) => pick(Number(e.target.value))}>
            {pages.map((p, i) => (
              <option key={p.id} value={i}>
                {i + 1} / {pages.length} {p.title}
              </option>
            ))}
          </select>
        </label>
        {board.cards
          .filter((c) => c.kind === 'group')
          .map((g) => (
            <details className="planItem" key={g.id}>
              <summary>
                <ChevronRight size={15} />
                {topicName(g, board.cards)}
              </summary>
              {board.cards
                .filter((c) => c.groupId === g.id)
                .map((c) => (
                  <div key={c.id}>
                    {c.url ? (
                      <a href={web(c.meta?.sourcePage) || web(c.url)} target="_blank" rel="noreferrer">
                        {c.kind === 'video' ? <Play size={13} /> : <Globe2 size={13} />}
                        {c.title}
                      </a>
                    ) : (
                      <>
                        <b>{c.title}</b>
                        <Markdown value={c.body} />
                      </>
                    )}
                  </div>
                ))}
            </details>
          ))}
        <p>Media previews can load from external sites.</p>
      </div>
      {error && (
        <div className="rs-alert" role="alert">
          {error}
        </div>
      )}
      <footer>
        <button disabled={pending} onClick={cancel}>
          Back
        </button>
        {refine && (
          <button disabled={pending} onClick={refine}>
            Refine first
          </button>
        )}
        <button
          disabled={pending || (incomplete && ack !== gate) || (dest === 'new' && !name.trim())}
          className="primary"
          onClick={() => approve(dest, name)}
        >
          <Check size={15} />
          {dest === 'new'
            ? 'Create revision'
            : dest === 'replace'
              ? 'Back up & replace'
              : pages.length === 1
                ? incomplete
                  ? 'Add draft'
                  : 'Add page'
                : 'Add ' + pages.length + ' pages'}
        </button>
      </footer>
    </section>
  )
}
