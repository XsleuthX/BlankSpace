import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, AudioLines, Check, ExternalLink, Trash2 } from 'lucide-react'
import { currentAI } from './ai'
import { AISettings } from './AISettings'
import { connectStory } from './bridge'
import {
  analyse,
  batches,
  models,
  proposal,
  type ModelId,
  type Clip,
  type Batch,
  type Receipt,
} from './assembly'
import { fmt } from './model'
import './assembly.css'

export function StoryPanel({
  seed,
  change,
  close,
}: {
  seed: string
  change: (name: string) => void
  close: () => void
}) {
  const [brief, write] = useState(seed)
  const [batch, setBatch] = useState<Batch>()
  const [expanded, expand] = useState<string[]>([])
  const [model, pick] = useState<ModelId>('gpt-6.2-sol')
  const [clips, setClips] = useState<Clip[]>([])
  const [reviewed, review] = useState(false)
  const [waiting, wait] = useState(''),
    [error, report] = useState('')
  const [done, finish] = useState<Receipt>()
  const task = useRef<(() => void) | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const ai = currentAI(),
    ready = ai?.personal && ai.id === 'openai'
  const chunks = useMemo(() => (batch ? batches(batch).length : 0), [batch])
  const total = clips.reduce((n, c) => n + c.sout - c.sin, 0)
  const inputs = batch?.sources.reduce((n, s) => n + s.lines.length, 0) || 0
  useEffect(
    () => () => {
      task.current?.()
      task.current = null
    },
    [],
  )
  useEffect(() => {
    log.current?.scrollIntoView({ block: 'nearest' })
  }, [error, waiting, done, reviewed])
  function cancel() {
    task.current?.()
    task.current = null
    if (waiting.includes('approval')) report('If you approved the draft, check Story before retrying.')
    wait('')
  }
  function open(send = false) {
    if (task.current) return
    report('')
    try {
      wait(
        send
          ? 'Waiting for final approval in Transcriber…'
          : 'Choose interviews in the Transcriber window…',
      )
      task.current = connectStory(
        send ? proposal(batch!, clips) : { mode: 'interviews' },
        (result, problem) => {
          task.current = null
          wait('')
          if (problem || !result) {
            report(problem || 'No reply. Check Transcriber.')
            return
          }
          if ('count' in result) finish(result)
          else {
            expand([])
            setBatch(result)
            setClips([])
            review(false)
          }
        },
      )
    } catch (e) {
      wait('')
      report((e as Error).message)
    }
  }
  async function run() {
    if (!batch || task.current) return
    const controller = new AbortController()
    task.current = () => controller.abort()
    report('')
    try {
      const result = await analyse(batch, brief.trim(), model, controller.signal, wait)
      if (!controller.signal.aborted) {
        setClips(result)
        review(true)
      }
    } catch (e) {
      if (!controller.signal.aborted) report((e as Error).message)
    } finally {
      if (!controller.signal.aborted) {
        task.current = null
        wait('')
      }
    }
  }
  function move(index: number, to: number) {
    const next = clips.slice(),
      [clip] = next.splice(index, 1)
    if (to >= 0) next.splice(to, 0, clip)
    setClips(next)
  }
  if (done)
    return (
      <div className="cutComplete">
        <Check />
        <h3>{done.count} soundbites saved</h3>
        <p>
          Open Story in {batch?.title} to review the new rows.{' '}
          {done.shared ? 'The shared project has synced.' : 'The draft is saved on this device.'}{' '}
          Existing rows were kept.
        </p>
        <button className="primary" onClick={close}>
          Done
        </button>
      </div>
    )
  return (
    <>
      <div className="cutSteps">
        {['Interviews', 'Analysis', 'Review', 'Approval'].map((v, i) => (
          <span
            key={v}
            aria-current={
              i === (waiting.includes('approval') ? 3 : reviewed ? 2 : batch ? 1 : 0)
                ? 'step'
                : undefined
            }
          >
            {i + 1} · {v}
          </span>
        ))}
      </div>
      {!reviewed ? (
        <>
          <label>
            Editorial brief
            <textarea
              rows={3}
              disabled={!!waiting}
              value={brief}
              maxLength={4000}
              onChange={(e) => write(e.target.value)}
              placeholder="Build a 90-second opening. Contrast the driver's experience with the engineer’s explanation. End on an unresolved question."
            />
          </label>
          <div className="cutSource">
            <div>
              <b>
                {batch ? batch.title + ' · Track ' + batch.track : 'Open your project in Transcriber'}
              </b>
              <p>
                {batch
                  ? inputs + ' cues · ' + batch.sources.length + ' recordings'
                  : 'Keep it open in this browser. Select up to eight recordings from one project.'}
              </p>
            </div>
            <button disabled={!!waiting} className="control" onClick={() => open()}>
              <AudioLines size={17} />
              {batch ? 'Reselect' : 'Choose interviews'}
            </button>
          </div>
          {batch && (
            <div className="cutList">
              {batch.sources.map((s, i) => (
                <details
                  key={batch.grant + s.asset}
                  onToggle={(e) => {
                    const open = e.currentTarget.open
                    expand((ids) => (open ? [...ids, s.asset] : ids.filter((id) => id !== s.asset)))
                  }}
                >
                  <summary>
                    {i + 1}. {s.label} · {s.lines.length} cues
                  </summary>
                  {expanded.includes(s.asset) &&
                    s.lines.map((l) => (
                      <p key={l.id}>
                        <b>
                          {fmt(l.start)} {l.speaker}
                        </b>{' '}
                        {l.text}
                      </p>
                    ))}
                </details>
              ))}
            </div>
          )}
          {!ready && (
            <details open>
              <summary>Connect your OpenAI API key</summary>
              <AISettings onChange={change} />
            </details>
          )}
          <label>
            Story model
            <select disabled={!!waiting} value={model} onChange={(e) => pick(e.target.value as ModelId)}>
              {Object.entries(models).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p>
            Refer to each recording by number in your brief. This run sends the brief, numbered cue text,
            times and speakers directly to OpenAI. Media, filenames and board content stay out of the
            request.{' '}
            {batch &&
              'Up to ' + (chunks === 1 ? '1 paid request' : chunks + 1 + ' paid requests') + '. '}
            Model access and costs depend on your API account.
          </p>
          {!waiting && (
            <button disabled={!batch || !ready || !brief.trim()} className="primary" onClick={run}>
              Analyse with OpenAI
            </button>
          )}
          {clips.length > 0 && !waiting && (
            <button className="control" onClick={() => review(true)}>
              Back to previous selection
            </button>
          )}
        </>
      ) : (
        <>
          <div className="cutSummary">
            <b>
              {clips.length} clips · {fmt(total)} total
            </b>
            <span>
              {new Set(clips.map((c) => c.source)).size} of {batch?.sources.length} interviews
            </span>
          </div>
          <p>
            Check the source wording and context. The AI suggested the order and notes. Transcriber will
            verify the original cues before you approve.
          </p>
          <div className="cutReview">
            {clips.map((c, i) => {
              const lines = batch!.sources[c.source - 1].lines
              return (
                <article key={c.source + '-' + c.start}>
                  <div className="cutSource">
                    <b>
                      {i + 1}. {c.title}
                    </b>
                    <div className="cutTools">
                      <button
                        aria-label={'Move clip ' + (i + 1) + ' up'}
                        disabled={!!waiting || i === 0}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        aria-label={'Move clip ' + (i + 1) + ' down'}
                        disabled={!!waiting || i === clips.length - 1}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        aria-label={'Remove clip ' + (i + 1)}
                        disabled={!!waiting}
                        onClick={() => move(i, -1)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  <small>
                    {c.label} · {c.speaker || 'Track ' + batch!.track} · {fmt(c.sin)} – {fmt(c.sout)}
                  </small>
                  <blockquote>{c.text}</blockquote>
                  <p>{c.why}</p>
                  {(c.start > 1 || c.end < lines.length) && (
                    <details>
                      <summary>Surrounding dialogue</summary>
                      {c.start > 1 && <p>Before · {lines[c.start - 2].text}</p>}
                      {c.end < lines.length && <p>After · {lines[c.end].text}</p>}
                    </details>
                  )}
                </article>
              )
            })}
          </div>
          {!waiting && (
            <div className="cutActions">
              <button
                className="control"
                onClick={() => {
                  review(false)
                  report('')
                }}
              >
                Revise brief
              </button>
              <button disabled={!clips.length} className="primary" onClick={() => open(true)}>
                <ExternalLink size={16} />
                Review in Transcriber
              </button>
            </div>
          )}
        </>
      )}
      <div ref={log}>
        {error && (
          <p role="alert" className="cutError">
            {error}
          </p>
        )}
        {waiting && (
          <div className="cutActions">
            <b role="status">{waiting}</b>
            <button className="control" onClick={cancel}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </>
  )
}
