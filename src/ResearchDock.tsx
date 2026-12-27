import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowUp,
  ChevronDown,
  GitBranch,
  History,
  KeyRound,
  SlidersHorizontal,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { requestChat, type ChatInput } from './ai'
import {
  appendExchange,
  citedSources,
  noteBody,
  recentHistory,
  workflowDraft,
  type Exchange,
} from './conversation'
import { buildContext, type Scope } from './researchContext'
import { readConversation, saveConversation, transientStorage } from './projects'
import { examples } from './Flow'
import type { Card, Board } from './model'
import type { Project } from './workspace'

type Mode = 'chat' | 'workflow'
type Props = {
  project: Project
  board: Board
  chosen: Card[]
  read: (id: string) => Promise<Board | undefined>
  select: (ids: string[]) => void
  mode: Mode
  setMode: (mode: Mode) => void
  ai: string
  expanded: boolean
  expand: (value: boolean) => void
  command: RefObject<HTMLTextAreaElement | null>
  prompt: string
  compose: (s: string) => void
  plan: () => void
  choose: (s: string) => void
  busy: boolean
  settings: () => void
  saveNote: (title: string, body: string) => void
}
type Preview = { input: ChatInput; summary: string; page: string; truncated: boolean }
const starters = [
  ['Find gaps', 'Review the evidence, flag unsupported claims and suggest three ways to verify them.'],
  [
    'Plan interviews',
    'Suggest people to interview and write five questions that would test the main story angle.',
  ],
  [
    'Draft an outline',
    'Draft a short explainer outline. Cite the cards for each point and flag missing sources.',
  ],
]
export function ResearchDock({
  project,
  board,
  chosen,
  read,
  select,
  mode,
  setMode,
  ai,
  expanded,
  expand,
  command,
  prompt,
  compose,
  plan,
  choose,
  busy,
  settings,
  saveNote,
}: Props) {
  const [turns, show] = useState<Exchange[]>([]),
    [loaded, ready] = useState(false)
  const original = useRef<Exchange[]>([])
  const [draft, setDraft] = useState(''),
    [scope, changeScope] = useState<Scope>(),
    [memory, remember] = useState(true)
  const [review, preview] = useState<Preview>(),
    [clearing, confirmClear] = useState(false)
  const [error, report] = useState(''),
    [warning, warn] = useState(''),
    [pending, wait] = useState(false)
  const log = useRef<HTMLDivElement>(null),
    task = useRef<AbortController | null>(null)
  const current = scope ?? (chosen.length ? 'selection' : 'page')
  const chat = mode === 'chat'
  const text = chat ? draft : prompt
  const update = chat ? setDraft : compose
  const title = ai.split(' · ')[0]
  const page = project.pages.find((p) => p.id === board.id)?.name || board.title
  const selected = chosen.map((c) => c.id).join('|')
  const history = recentHistory(turns, memory)
  const focus = () => requestAnimationFrame(() => command.current?.focus())
  const stop = () => {
    task.current?.abort()
    task.current = null
    wait(false)
  }

  useEffect(() => {
    let mounted = true
    readConversation(project.id)
      .then((data) => {
        if (!mounted) return
        original.current = data
        show(data)
      })
      .catch(() => {
        if (mounted) warn('Unable to load saved chat. Keep a copy of important replies.')
      })
      .finally(() => {
        if (mounted) ready(true)
      })
    return () => {
      mounted = false
      task.current?.abort()
    }
  }, [project.id])
  useEffect(() => {
    preview(undefined)
    confirmClear(false)
    report('')
  }, [ai, board, project, selected, current, memory, expanded, mode])
  useEffect(() => {
    if (!expanded || !chat || !log.current) return
    const box = log.current
    const last = box.querySelector<HTMLElement>('.rs-turn:last-of-type')
    box.scrollTop = review ? 0 : pending ? box.scrollHeight : last?.offsetTop || 0
  }, [review, pending, expanded, turns, chat])
  useEffect(() => {
    const box = command.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = (expanded ? Math.min(box.scrollHeight, 100) : 34) + 'px'
  }, [expanded, text, command, review])
  async function store(next: Exchange[]) {
    await saveConversation(project.id, next, original.current)
    original.current = next
    warn('')
  }
  async function clearChat() {
    if (pending) return
    wait(true)
    try {
      await store([])
      show([])
      confirmClear(false)
      report('')
    } catch {
      warn('Could not clear chat. Check storage or reopen the project.')
    } finally {
      wait(false)
    }
  }
  async function submit() {
    if (!chat) {
      plan()
      return
    }
    expand(true)
    if (pending || !loaded || task.current) return
    if (!ai) {
      settings()
      return
    }
    const question = draft.trim()
    if (!question) {
      focus()
      return
    }
    confirmClear(false)
    report('')
    const action = new AbortController()
    task.current = action
    wait(true)
    try {
      if (!review) {
        if (current === 'selection' && !chosen.length)
          throw Error('Select cards first or choose another source.')
        const source = await buildContext(current, project, board, chosen, read)
        if (action.signal.aborted) return
        const summary = !source.text
          ? 'No cards'
          : source.cards +
            ' of ' +
            source.total +
            (source.total === 1 ? ' card · ' : ' cards · ') +
            source.pages +
            (source.pages === 1 ? ' page' : ' pages')
        preview({
          input: { prompt: question, history, context: source.text },
          summary,
          page,
          truncated: source.truncated,
        })
        return
      }
      preview(undefined)
      const answer = await requestChat(review.input, action.signal)
      if (action.signal.aborted) return
      const next = appendExchange(turns, {
        question: review.input.prompt,
        answer,
        model: ai,
        page: review.page,
        sources: citedSources(answer, review.input.context),
      })
      show(next)
      setDraft('')
      try {
        await store(next)
      } catch {
        warn('This chat could not be saved. Keep a copy of replies and reopen the project.')
      }
    } catch (e) {
      if (!action.signal.aborted)
        report(e instanceof Error ? e.message : 'Request failed. Review your connection.')
    } finally {
      if (task.current === action) {
        task.current = null
        wait(false)
      }
    }
  }

  return (
    <section
      aria-label="AI assistant"
      className={'ask dock research ' + (expanded ? 'expanded' : '')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {expanded && (
        <>
          <div className="rs-head">
            <div className="rs-tabs">
              <button
                aria-pressed={chat}
                onClick={() => {
                  setMode('chat')
                  focus()
                }}
              >
                Research
              </button>
              <button
                aria-pressed={!chat}
                onClick={() => {
                  setMode('workflow')
                  focus()
                }}
              >
                Workflow
              </button>
            </div>
            <button className="rs-connect" title={ai || 'Connect an AI provider'} onClick={settings}>
              {ai ? <SlidersHorizontal size={15} /> : <KeyRound size={15} />}
              <span>{title || 'Connect API'}</span>
            </button>
            <button title="Minimise assistant" onClick={() => expand(false)}>
              <ChevronDown size={17} />
            </button>
          </div>
          {chat ? (
            <>
              {!review && (
                <div className="rs-tools">
                  <select
                    aria-label="Research sources"
                    disabled={pending}
                    value={current}
                    onChange={(e) => changeScope(e.target.value as Scope)}
                  >
                    <option value="none">No cards</option>
                    <option value="selection">Selected ({chosen.length})</option>
                    <option value="page">This page ({board.cards.length})</option>
                    <option value="project">Whole project</option>
                  </select>
                  <button
                    className="rs-memory"
                    aria-pressed={memory}
                    disabled={pending}
                    title="Include recent questions and replies from this project"
                    onClick={() => remember(!memory)}
                  >
                    <History size={14} />
                    Memory {memory ? 'on' : 'off'}
                  </button>
                  {!!turns.length && (
                    <button
                      title="Clear chat"
                      aria-label="Clear chat"
                      disabled={pending}
                      onClick={() => confirmClear(!clearing)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )}
              {clearing && (
                <div className="rs-clear">
                  Erase this project’s local chat?
                  <button disabled={pending} onClick={() => confirmClear(false)}>
                    Cancel
                  </button>
                  <button disabled={pending} onClick={clearChat}>
                    Erase
                  </button>
                </div>
              )}
              <div className="rs-log" ref={log} role="region" aria-label="Project conversation">
                {review ? (
                  <div className="rs-review">
                    <strong>Review before sending</strong>
                    <div className="rs-caption">
                      {ai} · {review.summary} · {review.input.history.length / 2} earlier{' '}
                      {review.input.history.length === 2 ? 'exchange' : 'exchanges'}
                    </div>
                    <div className="rs-question">{review.input.prompt}</div>
                    {review.truncated && (
                      <p>Some sources were shortened or omitted. Select fewer cards for more detail.</p>
                    )}
                    {!!review.input.context && (
                      <details>
                        <summary>
                          Card text ({review.input.context.length.toLocaleString()} characters)
                        </summary>
                        <div>{review.input.context}</div>
                      </details>
                    )}
                    {!!review.input.history.length && (
                      <details>
                        <summary>Conversation history</summary>
                        {review.input.history.map((entry, i) => (
                          <div key={i}>
                            <b>{entry.role === 'user' ? 'You' : 'Assistant'}</b>
                            {'\n' + entry.content}
                          </div>
                        ))}
                      </details>
                    )}
                    <div className="rs-caption">
                      Only send material you can share. Earlier replies may quote other pages. API usage may
                      incur charges.
                    </div>
                  </div>
                ) : (
                  <>
                    {!turns.length && !pending && (
                      <div className="rs-intro">
                        <strong>{loaded ? 'What are you researching?' : 'Opening conversation…'}</strong>
                        <div className="rs-caption">
                          Ask about your cards or develop a story angle. You can review the text before
                          sending. No live web search or attachments.
                        </div>
                        <div className="rs-options">
                          {starters.map(([name, value]) => (
                            <button
                              key={name}
                              onClick={() => {
                                setDraft(value)
                                focus()
                              }}
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {turns.map((turn, i) => (
                      <article key={i} className="rs-turn">
                        <div className="rs-question">{turn.question}</div>
                        <div className="rs-caption">
                          {turn.model} · {turn.page}
                        </div>
                        <div className="rs-answer">{turn.answer}</div>
                        {!!turn.sources.length && (
                          <details>
                            <summary>Sources ({turn.sources.length})</summary>
                            <div>{turn.sources.join('\n')}</div>
                          </details>
                        )}
                        <div className="rs-options">
                          <button
                            onClick={() => saveNote(turn.question.slice(0, 96), noteBody(turn))}
                            title={'Add note to ' + page}
                          >
                            <StickyNote size={14} />
                            Add note
                          </button>
                          <button
                            onClick={() => choose(workflowDraft(turn, memory ? turns.slice(0, i) : []))}
                          >
                            <GitBranch size={14} />
                            Use in workflow
                          </button>
                        </div>
                      </article>
                    ))}
                    {pending && !clearing && (
                      <div className="rs-caption" role="status">
                        Waiting for {title}…
                      </div>
                    )}
                  </>
                )}
              </div>
              {!review && (
                <div className="rs-status">
                  {transientStorage() || warning ? 'Session only' : 'Local chat'} ·{' '}
                  {memory
                    ? history.length === 2
                      ? '1 prior exchange included'
                      : history.length / 2 + ' prior exchanges included'
                    : 'New messages only'}
                </div>
              )}
              {(warning || error) && (
                <div role="alert" className="rs-alert">
                  {warning} {error}
                </div>
              )}
            </>
          ) : (
            <div className="suggest">
              <div className="inline">
                <strong>{ai || 'Local rules'}</strong>
                {!!ai && <button onClick={() => select(board.cards.map((c) => c.id))}>All cards</button>}
                {!!ai && !!chosen.length && <button onClick={() => select([])}>Clear</button>}
                <small>
                  {ai
                    ? chosen.length + ' cards included'
                    : chosen.length
                      ? chosen.length + ' selected'
                      : 'Current page'}
                </small>
              </div>
              {examples.slice(0, 3).map((s) => (
                <button key={s} onClick={() => choose(s)}>
                  <GitBranch />
                  {s}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {review && expanded && chat ? (
        <div className="rs-send">
          <button
            onClick={() => {
              preview(undefined)
              focus()
            }}
          >
            Back
          </button>
          <button className="primary" disabled={pending} onClick={submit}>
            <ArrowUp size={16} />
            Send to {title}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <button
            type="button"
            className="spark"
            title="Open AI assistant"
            onClick={() => {
              expand(true)
              focus()
            }}
          >
            <Sparkles />
          </button>
          <textarea
            ref={command}
            rows={1}
            value={text}
            maxLength={4000}
            readOnly={chat && pending}
            onFocus={() => expand(true)}
            onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (!pending || !chat) void submit()
              }
            }}
            placeholder={
              chat
                ? pending
                  ? 'Waiting for reply…'
                  : turns.length
                    ? 'Ask a follow-up…'
                    : 'Ask about your research…'
                : busy
                  ? 'Planning…'
                  : ai
                    ? 'Ask AI to build a workflow…'
                    : 'Describe a workflow…'
            }
            aria-label={chat ? 'Research prompt' : 'Workflow prompt'}
          />
          {chat && pending ? (
            <button type="button" title="Stop reply" className="submit" onClick={stop}>
              <Square size={14} />
            </button>
          ) : (
            <button
              type="submit"
              title={chat ? (ai ? 'Review message' : 'Set up research chat') : 'Build workflow'}
              disabled={chat ? !loaded : busy}
              className="submit"
            >
              <ArrowUp />
            </button>
          )}
        </form>
      )}
    </section>
  )
}
