import {CompleteBoard} from './CompleteBoard'
import { type Job, designBoard } from './designer'
import { DesignControls, PublicJobs } from './DesignControls'
import { defaultDesign, type Direction } from './design'
import { suggestMedia, publicTerms } from './mediaScout'

import { onePage } from './outline'
import { investigate, initialBudget } from './researchAgent'
import { AgentLog } from './AgentLog'
import { researchPlan } from './researchBoard'
import { BoardReview, BriefFields, type BoardPlan } from './ResearchPlan'
import { suggestBrief, briefPrompt, type Brief } from './researchBrief'
import { PhotoSearch, type AttachPhotos } from './PhotoSearch'
import { supportsVisuals, researchEndpoints } from './personal.mjs'
import { formats, gather, summary as countSources, type Target } from './researchSearch'
import { resolveRevision, revisionInput, saveRevision } from './revisions'
import { ResearchCompare } from './ResearchCompare'
import { storyIntent } from './assembly'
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
import type { ResearchModel } from './personal.mjs'
import { researchModels } from './personal.mjs'
import { requestChat, requestResearch, currentAI, type ChatInput } from './ai'
import { Globe, Images, PanelsTopLeft } from 'lucide-react'
import { VisualPicker } from './VisualPicker'
import { snapshot, type SnapshotChoice } from './visuals'
import type { Research } from './personal.mjs'
import { ResearchText } from './CitedText'
import { withShots } from './storyboard'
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
import { uid, type Card, type Board } from './model'
import type { Project } from './workspace'

type ResearchChoice = ResearchModel | ''
type Mode = 'chat' | 'workflow'
type Props = {
  complete:(before:Board,after:Board)=>void
  sample: () => void
  attachPhotos: AttachPhotos
  assembly: (s: string) => void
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
  build: (
    boards: Board[],
    options: Omit<
      Extract<import('./workspace').WorkspaceAction, { type: 'researchPages' }>,
      'type' | 'boards'
    >,
  ) => Promise<void>
  saveNote: (title: string, body: string) => void
}
type Preview = {
  design: Direction
  targets: Target[]
  keywords: string
  repair: boolean
  agent?: Target[]
  brief?: Brief
  verify?: boolean
  choice: ResearchChoice
  label: string
  extra: Target[]
  refining?: { base: Exchange; follow: string; cards: string }
  input: ChatInput
  research: Research
  summary: string
  page: string
  truncated: boolean
}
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
  complete,
  sample,
  attachPhotos,
  assembly,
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
  build,
}: Props) {
  const [proposal, setProposal] = useState<{ plan: BoardPlan; turn: Exchange; pageId: string }>()
  function inspect(turn: Exchange) {
    setProposal({ plan: researchPlan(turn), turn, pageId: board.id })
    report('')
  }
  const [photos, browse] = useState(false)
  const [extra, include] = useState<Target[]>([])
  const [progress, status] = useState('')
  const [turns, show] = useState<Exchange[]>([]),
    [loaded, ready] = useState(false)
  const original = useRef<Exchange[]>([])
  const [originalTurn, refine] = useState<Exchange>()
  const [proposals, propose] = useState<Exchange[]>([])
  const candidate = proposals.at(-1)
  const base = candidate || originalTurn
  const [draft, setDraft] = useState(''),
    [scope, changeScope] = useState<Scope>(),
    [memory, remember] = useState(true)
  const [completion,finishBoard]=useState<Board>()
  useEffect(()=>finishBoard(undefined),[board.id,ai,mode])
  useEffect(()=>{if(!expanded)finishBoard(undefined)},[expanded])
  const [publicJobs,setJobs]=useState<{jobs:Job[];finish:(j:Job[])=>void}>()
  const [review, preview] = useState<Preview>(),
    [clearing, confirmClear] = useState(false)
  const [error, report] = useState(''),
    [warning, warn] = useState(''),
    [pending, wait] = useState(false)
  const log = useRef<HTMLDivElement>(null),
    task = useRef<AbortController | null>(null)
  const current = scope ?? (base ? 'none' : undefined) ?? (chosen.length ? 'selection' : 'page')
  const chat = mode === 'chat'
  const text = chat ? draft : prompt
  const update = chat ? setDraft : compose
  const title = ai.split(' · ')[0]
  const connection = currentAI()
  const deepSeek = connection?.id === 'deepseek'
  const available = !!connection && Object.hasOwn(researchEndpoints, connection.id)
  const visualsReady = !!connection && supportsVisuals(connection.id, connection.model)
  const personal = connection?.id === 'openai' && connection.personal
  const [drawer, setDrawer] = useState<'tools' | 'ideas' | ''>('')
  const contextName =
    current === 'none'
      ? 'No cards'
      : current === 'page'
        ? 'This page'
        : current === 'selection'
          ? chosen.length + ' selected'
          : 'Whole project'
  useEffect(() => {
    setDrawer('')
  }, [expanded, mode, board.id, ai, !!review])
  const [pickedModel, pickModel] = useState<ResearchChoice>('')
  const choice = personal ? pickedModel : ''
  const modelLabel = choice ? researchModels[choice] : ai
  useEffect(() => {
    pickModel('')
  }, [ai, personal])

  const [online, search] = useState(false),
    [autoBoard, auto] = useState(false),
    [visualPanel, toggleVisuals] = useState(false)
  const [shots, setShots] = useState<SnapshotChoice[]>([])
  const interactive = available && review?.brief?.layout === 'interactive'
  const scouting = interactive && review?.research.web && publicTerms(review.keywords)
  const searches = scouting ? review!.targets : []
  const baseExtra = review?.extra.filter((k) => !searches.includes(k)) || []
  const requestCount = review
    ? (review.agent
        ? initialBudget(review.agent.length)
        : 1 +
          baseExtra.length +
          Number(!!review.verify) +
          Number(deepSeek && review.research.web && review.research.board)) +
      (interactive ? 1 + Number(review.repair) + searches.filter((k) => k !== 'Image').length : 0)
    : 0
  const badges = [
    online && 'Web',
    autoBoard && 'Board',
    shots.length > 0 && shots.length + ' visual' + (shots.length === 1 ? '' : 's'),
    contextName,
    !base && memory && 'Memory',
  ]
    .filter(Boolean)
    .join(' · ')
  const [preparing, prepare] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    setProposal(undefined)
    search(false)
    auto(false)
    browse(false)
    include([])
    toggleVisuals(false)
    setShots([])
  }, [ai, board.id])
  const page = project.pages.find((p) => p.id === board.id)?.name || board.title
  const selected = chosen.map((c) => c.id).join('|')
  const history = recentHistory(turns, memory)
  const focus = () => requestAnimationFrame(() => command.current?.focus())
  const stop = () => {
    task.current?.abort()
    task.current = null
    prepare(false)
    status('')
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
    generation.current++
    preview(undefined)
    confirmClear(false)
    report('')
  }, [
    ai,
    board,
    project,
    selected,
    current,
    memory,
    expanded,
    mode,
    online,
    autoBoard,
    shots,
    extra,
    choice,
  ])
  useEffect(() => {
    if (!expanded || !chat || !log.current) return
    const box = log.current
    const last = box.querySelector<HTMLElement>('.rs-turn:last-of-type')
    box.scrollTop = review || base ? 0 : pending ? box.scrollHeight : last?.offsetTop || 0
  }, [!!review, pending, expanded, turns, chat, base])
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
  function target(turn?: Exchange) {
    setDrawer('')
    refine(turn)
    propose([])
    preview(undefined)
    report('')
    setDraft('')
    changeScope(undefined)
    confirmClear(false)
    auto(false)
    search(!!(turn?.agent && available))
    setShots([])
    toggleVisuals(false)
    if (turn) focus()
  }
  async function approve() {
    if (!originalTurn || !candidate || pending || draft.trim()) return
    wait(true)
    try {
      const next = saveRevision(turns, originalTurn, {
        ...candidate,
        resultId: uid(),
        parentResult: originalTurn.resultId,
      })
      await store(next)
      show(next)
      target()
      inspect(next[next.length - 1])
    } catch (e) {
      report(e instanceof Error ? e.message : 'Could not save this revision.')
    } finally {
      wait(false)
    }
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
    if (!(chat && (base || online || autoBoard)) && !pending && !review && storyIntent(text))
      return assembly(text.trim())
    if (!chat) {
      plan()
      return
    }
    expand(true)
    if (pending || !loaded || task.current) return
    if(!review&&!base&&board.cards.length&&/^(?:complete|enrich) (?:this|my|the) board\b|^(?:完善|补充)(?:这张|这个)?画布/i.test(draft.trim())){
      finishBoard(board)
      return
    }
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
        const start = generation.current
        prepare(true)
        const selectedIds = withShots(
          board.cards,
          chosen.map((c) => c.id),
        )
        const source = await buildContext(
          current,
          project,
          board,
          board.cards.filter((c) => selectedIds.has(c.id)),
          read,
        )
        const visuals: Research['visuals'] = []
        if (visualsReady)
          for (const item of shots) {
            const asset = board.cards.find((c) => c.id === item.id)
            if (!asset) throw Error('A selected visual has changed. Remove it or select it again.')
            visuals.push(await snapshot(asset, item.at, action.signal))
          }
        if (generation.current !== start) throw Error('The page changed. Review your request again.')
        if (action.signal.aborted) return
        const summary = !source.text
          ? 'No card text'
          : source.cards +
            ' of ' +
            source.total +
            (source.total === 1 ? ' card · ' : ' cards · ') +
            source.pages +
            (source.pages === 1 ? ' page' : ' pages')
        const continuing = !!(
          base?.agent &&
          available &&
          online &&
          !source.text &&
          !visuals.length &&
          !base.sources.length
        )
        preview({
          ...suggestMedia(base?.originalQuestion || base?.question || question),
          design: defaultDesign(),
          targets: [...new Set<Target>([...extra,...suggestMedia(base?.originalQuestion||base?.question||question).targets,...(/film|visual|mood|fashion|photo|旅行|影片|电影|图片/i.test(question)?['Image' as const]:[])])],
          repair: true,
          agent: continuing ? [...base!.agent!.targets] : undefined,
          brief: continuing
            ? {
                ...(base!.brief || suggestBrief(base!.originalQuestion || base!.question)),
                ...(onePage(question) ? { layout: 'single' } : {}),
              }
            : !base && autoBoard
              ? {
                  ...suggestBrief(question),
                  ...(available ? { layout: 'interactive', purpose: 'Follow my brief', assets: 'Choose useful evidence and visual references for this assignment' } : {}),
                }
              : available && base?.composition
                ? { ...(base.brief || suggestBrief(base.question)), layout: 'interactive' }
                : undefined,
          choice,
          label: modelLabel,
          extra: !base && autoBoard && available && online ? extra : [],
          input: base
            ? revisionInput(base, question, source.text)
            : { prompt: question, history, context: source.text },
          refining: base ? { base, follow: question, cards: source.text } : undefined,
          research: {
            web: available && online,
            visuals,
            board: continuing || (!base && autoBoard),
          },
          summary,
          page,
          truncated: source.truncated,
        })
        return
      }
      const started=performance.now()
      let userWait=0
      const outgoing = briefPrompt(
        review.agent && review.refining ? review.refining.follow : review.input.prompt,
        review.brief,
      )
      if (outgoing.length > 4000)
        throw Error(
          'The brief and its settings exceed 4,000 characters. Shorten the prompt or assignment fields.',
        )
      preview(undefined)
      const { research, choice: override } = review
      const connectionBefore = currentAI()
      const ask = (input: import('./personal.mjs').ResearchInput, signal?: AbortSignal) =>
        requestResearch(input, signal, override || undefined)
      const result =
        review.agent && available
          ? await investigate(
              {
                ...review.input,
                prompt: outgoing,
                context: review.refining ? '' : review.input.context,
                research,
              },
              review.agent,
              action.signal,
              status,
              ask,
              (n) =>
                window.confirm(
                  n +
                    ' requests used. Allow up to 4 more paid requests to finish checking this draft? Cancel keeps the draft and flags unfinished work.',
                ),
              review.refining?.base,
              deepSeek,
            )
          : available && (override || research.web || research.visuals.length || research.board)
            ? await gather(
                { ...review.input, prompt: outgoing, research },
                baseExtra,
                action.signal,
                status,
                ask,
                review.verify,
                deepSeek,
              )
            : {
                answer: await requestChat({ ...review.input, prompt: outgoing }, action.signal),
                links: [],
                issues: [],
              }
      if (action.signal.aborted) return
      const { answer, links, issues } = result
      const checks='checks' in result?result.checks as Exchange['checks']:undefined
      async function arrange(turn: Exchange): Promise<Exchange> {
        if (!interactive || !review?.brief) return turn
        status(searches.length ? 'Arranging cards and checking media…' : 'Arranging editable cards…')
        try {
          if (currentAI()?.model !== connectionBefore?.model || currentAI()?.id !== connectionBefore?.id)
            throw Error('The AI connection changed. Try again.')
          const designed = await designBoard(turn, {
            design:review.design, previous:review.refining?.base.composition,
            targets:searches, keywords:review.keywords,repair:review.repair,
            approve: jobs=>new Promise<Job[]>((resolve,reject)=>{
              const stop=()=>{setJobs(undefined);reject(new Error('Request cancelled'))}
              if(action.signal.aborted)return stop()
              action.signal.addEventListener('abort',stop,{once:true})
              const waiting=performance.now()
              setJobs({jobs,finish:approved=>{
                userWait+=performance.now()-waiting
                action.signal.removeEventListener('abort',stop)
                setJobs(undefined)
                resolve(approved)
              }})
            })
          },(input,signal)=>{
            if(currentAI()?.model!==connectionBefore?.model||currentAI()?.id!==connectionBefore?.id)throw Error('The AI connection changed. Try again.')
            return ask(input,signal)
          },action.signal,status)
          return {...designed, designMs:performance.now()-started-userWait}
        } catch (e) {
          action.signal.throwIfAborted()
          if (e instanceof Error && /connection changed|cancelled|Remove the API key/i.test(e.message))
            throw e
          return {
            ...turn,
            brief: { ...review.brief, layout: 'single' },
            issues: [
              ...(turn.issues || []),
              'The model could not finish the interactive layout. Saved the research draft for review.',
            ],
          }
        }
      }
      if (review.refining) {
        const { base, follow, cards } = review.refining
        const proposed =
          review.agent && 'agent' in result
            ? {
                question: follow,
                answer,
                links,
                issues,
                sources: [],
                model: review.label,
                page: review.page,
                brief: review.brief,
                agent: result.agent as Exchange['agent'],
                date: new Date().toISOString().slice(0, 10),
                originalQuestion: base.originalQuestion || base.question,
                revision: (base.revision || 1) + 1,
              }
            : resolveRevision(
                base,
                {
                  question: follow,
                  answer,
                  links,
                  sources: [],
                  model: review.label,
                  page: review.page,
                  date: new Date().toISOString().slice(0, 10),
                },
                cards,
                research.visuals.map((v, i) => '[V' + (i + 1) + '] ' + v.label),
              )
        const arranged = await arrange({ ...proposed, checks, issues, brief: review.brief || proposed.brief })
        action.signal.throwIfAborted()
        propose([...proposals.slice(-4), arranged])
        setDraft('')
        setShots([])
        toggleVisuals(false)
        return
      }
      const next = appendExchange(
        turns,
        await arrange({
          checks,
          resultId: uid(),
          question: review.input.prompt,
          brief: review.brief,
          agent: 'agent' in result ? (result.agent as Exchange['agent']) : undefined,
          issues,
          answer,
          model: review.label,
          page: review.page,
          links,
          date: new Date().toISOString().slice(0, 10),
          sources: [
            ...citedSources(answer, review.input.context),
            ...research.visuals.map((v, i) => '[V' + (i + 1) + '] ' + v.label),
          ],
        }),
      )
      action.signal.throwIfAborted()
      show(next)
      setDraft('')
      setShots([])
      toggleVisuals(false)
      auto(false)
      include([])
      try {
        await store(next)
      } catch {
        warn('This chat could not be saved. Keep a copy of replies and reopen the project.')
      }
      if (research.board && !action.signal.aborted) inspect(next[next.length - 1])
    } catch (e) {
      if (!action.signal.aborted)
        report(e instanceof Error ? e.message : 'Request failed. Review your connection.')
    } finally {
      if (task.current === action) {
        task.current = null
        status('')
        prepare(false)
        wait(false)
      }
    }
  }

  if(completion&&expanded&&chat)return <CompleteBoard board={completion} chosen={chosen} initial={draft.slice(0,550)} provider={modelLabel} ask={available?(input,signal)=>requestResearch(input,signal,choice||undefined):undefined} close={()=>finishBoard(undefined)} apply={next=>{complete(completion,next);finishBoard(undefined);setDraft('')}}/>
  if(publicJobs)return <PublicJobs {...publicJobs}/>
  if (proposal && expanded && chat && proposal.pageId === board.id) {
    return (
      <section
        className="ask dock research expanded"
        aria-label="AI assistant"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <BoardReview
          plan={proposal.plan}
          layout={(single) => setProposal({ ...proposal, plan: researchPlan(proposal.turn, single) })}
          revision={proposal.turn.revision}
          canReplace={
            !!proposal.turn.parentResult &&
            project.pages.some((t) => t.result === proposal.turn.parentResult)
          }
          defaultName={
            'V' +
            (proposal.turn.revision || 1) +
            ' · ' +
            proposal.plan.pages[0].title.replace(/^Story map · (R[0-9]+ · )?/, '').slice(0, 66)
          }
          pending={pending}
          error={error || warning}
          cancel={() => {
            setProposal(undefined)
            report('')
          }}
          refine={
            turns.includes(proposal.turn)
              ? () => {
                  setProposal(undefined)
                  target(proposal.turn)
                }
              : undefined
          }
          approve={async (destination, name) => {
            if (pending) return
            wait(true)
            try {
              const turn = proposal.turn
              const history = [turn]
              while (history[0].parentResult && history.length < 40) {
                const prev = turns.find((t) => t.resultId === history[0].parentResult)
                if (!prev || history.includes(prev)) break
                history.unshift(prev)
              }
              await build(proposal.plan.pages, {
                destination,
                name,
                useStarter: proposal.plan.single,
                result: turn.resultId,
                parent: turn.parentResult,
                history,
              })
              setProposal(undefined)
            } catch (e) {
              report(e instanceof Error ? e.message : 'Could not save pages.')
            } finally {
              wait(false)
            }
          }}
        />
      </section>
    )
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
          {chat && photos ? (
            <PhotoSearch
              attach={attachPhotos}
              close={() => browse(false)}
              anchor={chosen[0]?.title || board.cards.find((c) => c.meta?.researchRoot)?.title || ''}
            />
          ) : chat ? (
            <>
              {!review && !pending && (
                <div className="rs-drawers">
                  <div className="rs-drawer-row">
                    <button
                      aria-expanded={drawer === 'tools'}
                      aria-controls="rs-tools"
                      onClick={() => setDrawer(drawer === 'tools' ? '' : 'tools')}
                    >
                      <SlidersHorizontal size={14} /> Tools <ChevronDown size={14} />
                    </button>
                    <span title={badges}>{badges}</span>
                    {!base && (
                      <button
                        aria-expanded={drawer === 'ideas'}
                        aria-controls="rs-ideas"
                        onClick={() => setDrawer(drawer === 'ideas' ? '' : 'ideas')}
                      >
                        Ideas <ChevronDown size={14} />
                      </button>
                    )}
                  </div>
                  <div className="rs-drawer-body" id="rs-tools" hidden={drawer !== 'tools'}>
                    {personal && !review && (
                      <div className="researchModel">
                        <label>
                          Model
                          <select
                            aria-label="Research model"
                            value={choice}
                            disabled={pending}
                            onChange={(e) => pickModel(e.target.value as ResearchChoice)}
                          >
                            <option value="">Settings · {connection.model}</option>
                            {(Object.keys(researchModels) as ResearchModel[]).map((id) => (
                              <option key={id} value={id}>
                                {researchModels[id]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <span>
                          {choice === 'gpt-6.3-astra'
                            ? 'Complex · higher cost'
                            : choice
                              ? 'Balanced'
                              : 'Research only'}
                        </span>
                      </div>
                    )}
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
                        {!base && (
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
                        )}
                        {!base && !!turns.length && (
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
                    {!review && (
                      <div className="rv-tools">
                        <button
                          disabled={pending}
                          aria-pressed={available && online}
                          title={available ? 'Search public web sources' : 'Connect a research provider'}
                          onClick={() => (available ? search(!online) : settings())}
                        >
                          <Globe size={14} />
                          Web{available && online ? ' on' : ''}
                        </button>
                        <button
                          disabled={pending}
                          aria-pressed={visualsReady && (visualPanel || !!shots.length)}
                          title={
                            visualsReady
                              ? 'Choose images, PDF pages and video frames'
                              : 'Choose a visual model in Settings'
                          }
                          onClick={() => (visualsReady ? toggleVisuals(!visualPanel) : settings())}
                        >
                          <Images size={14} />
                          Attach visuals{shots.length ? ' · ' + shots.length : ''}
                        </button>
                        {!base && (
                          <button
                            disabled={pending}
                            aria-pressed={autoBoard}
                            title="Plan research pages and review them before adding"
                            onClick={() => {
                              auto(!autoBoard)
                              if (!autoBoard && available) search(true)
                            }}
                          >
                            <PanelsTopLeft size={14} />
                            Build board
                          </button>
                        )}
                        {!!board.cards.length&&<button type="button" disabled={pending} onClick={()=>finishBoard(board)}>Complete this board</button>}
                        {!base && (
                          <button disabled={pending} onClick={() => browse(true)}>
                            Find images
                          </button>
                        )}
                      </div>
                    )}
                    {!base && !review && available && online && autoBoard && (
                      <div className="rs-extra">
                        <span>Extra search if missing</span>
                        {formats.map((k) => (
                          <button
                            key={k}
                            disabled={pending}
                            aria-pressed={extra.includes(k)}
                            onClick={() =>
                              include(extra.includes(k) ? extra.filter((x) => x !== k) : [...extra, k])
                            }
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                    )}
                    {visualsReady && visualPanel && !review && !pending && (
                      <VisualPicker cards={board.cards} chosen={chosen} items={shots} change={setShots} />
                    )}
                    {available && !visualsReady && (
                      <div className="rs-status">Choose DeepSeek Flash in Settings to attach visuals.</div>
                    )}
                    {!available && ai && !review && (
                      <div className="rs-status">
                        Connect OpenAI, Claude or DeepSeek for web search and visuals.
                      </div>
                    )}
                    {!base && !review && (
                      <div className="rs-status">
                        {transientStorage() || warning ? 'Session only' : 'Local chat'} ·{' '}
                        {memory
                          ? history.length === 2
                            ? '1 prior exchange included'
                            : history.length / 2 + ' prior exchanges included'
                          : 'New messages only'}
                      </div>
                    )}
                  </div>
                  {!base && (
                    <div className="rs-drawer-body" id="rs-ideas" hidden={drawer !== 'ideas'}>
                      <div className="rs-options">
                        {available && (
                          <button
                            onClick={() => {
                              if (!draft.trim())
                                setDraft(
                                  'Investigate [topic, place and date]. Compare primary evidence with independent reporting. Find a report, a photo and a YouTube clip. Explain why each matters and what remains unverified.',
                                )
                              changeScope('none')
                              remember(false)
                              setShots([])
                              toggleVisuals(false)
                              auto(true)
                              search(true)
                              setDrawer('')
                              focus()
                            }}
                          >
                            Research a topic
                          </button>
                        )}
                        {starters.map(([name, value]) => (
                          <button
                            key={name}
                            onClick={() => {
                              setDraft(value)
                              setDrawer('')
                              focus()
                            }}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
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
                      {review.label} · {review.summary} · {review.input.history.length / 2} earlier{' '}
                      {review.input.history.length === 2 ? 'exchange' : 'exchanges'}
                    </div>
                    {review.brief && (
                      <>
                        {' '}
                        <div className="requestCount">
                          Up to {requestCount} paid {requestCount === 1 ? 'request' : 'requests'} · Preview
                          before adding pages
                        </div>
                        {searches.length > 0 && (
                          <div className="rs-caption">
                            Scout after approval · {review.keywords} · {searches.join(' / ')} · Edit below
                          </div>
                        )}
                      </>
                    )}
                    <div className="rs-question">{review.refining?.follow || review.input.prompt}</div>
                    {review.brief && (
                      <>
                        <details className="rs-brief-options">
                          <summary>Brief and research options{review.agent ? ' · Agent on' : ''}</summary>
                          <BriefFields
                            interactive={available}
                            value={review.brief}
                            onChange={(brief) => preview({ ...review, brief })}
                          />
                          {review.research.web && (
                            <div className="agentChoice">
                              <label className="rsVerify">
                                <input
                                  aria-label="Research agent"
                                  type="checkbox"
                                  disabled={
                                    !!(
                                      (review.refining ? review.refining.cards : review.input.context) ||
                                      review.input.history.length ||
                                      review.research.visuals.length
                                    )
                                  }
                                  checked={!!review.agent}
                                  onChange={(e) =>
                                    preview({
                                      ...review,
                                      agent: e.target.checked ? [...formats] : undefined,
                                      verify: false,
                                    })
                                  }
                                />
                                <strong>Research agent</strong>
                              </label>
                              {(review.refining ? review.refining.cards : review.input.context) ||
                              review.input.history.length ||
                              review.research.visuals.length ? (
                                <p>
                                  Public briefs only. Go back, select No cards, clear any snapshots and turn
                                  off memory.
                                </p>
                              ) : (
                                <p>
                                  Edit the story, check every scene and graphic in batches and recheck
                                  corrections. Uses your public brief and public results. You’ll be asked
                                  before any extra requests. This may take several minutes.
                                </p>
                              )}
                              {review.agent && (
                                <>
                                  <div className="rs-extra">
                                    <span>Find media</span>
                                    {formats.map((k) => (
                                      <button
                                        key={k}
                                        type="button"
                                        aria-pressed={review.agent!.includes(k)}
                                        onClick={() =>
                                          preview({
                                            ...review,
                                            agent: review.agent!.includes(k)
                                              ? review.agent!.filter((x) => x !== k)
                                              : [...review.agent!, k],
                                          })
                                        }
                                      >
                                        {k}
                                      </button>
                                    ))}
                                  </div>
                                  <p>
                                    One search per selected format with fewer than two sources. Check every
                                    claim and media licence before use.
                                  </p>
                                </>
                              )}
                            </div>
                          )}
                          {review.research.web && !review.agent && !(interactive && review.design.mode==='Director' && review.research.board) && (
                            <label className="rsVerify">
                              <input
                                type="checkbox"
                                checked={!!review.verify}
                                onChange={(e) => preview({ ...review, verify: e.target.checked })}
                              />
                              Check key facts with primary sources
                            </label>
                          )}
                          {review.verify && (
                            <p>
                              {review.input.context ||
                              review.input.history.length ||
                              review.research.visuals.length
                                ? 'Checks the brief alone. Private context and the draft stay out of the second search.'
                                : 'Compares your brief and first draft with newer sources.'}{' '}
                              Confirm any corrections against the linked evidence.
                            </p>
                          )}
                        </details>
                        {interactive && (
                          <div className="rs-scout">
                            <strong>Canvas designer</strong>
                            <DesignControls d={review.design} vision={visualsReady} set={design=>preview({...review,design,verify:design.mode!==review.design.mode && !review.agent && review.research.web && review.research.board ? design.mode==='Director' : review.verify,repair:design.mode!=='Quick'})}/>
                            {review.research.web && review.research.board && !review.agent && review.design.mode==='Director' &&
                             <label><input type="checkbox" checked={!!review.verify} onChange={e=>preview({...review,verify:e.target.checked})}/> Check primary sources before design · up to 1 extra request</label>}
                            <label>
                              <input
                                type="checkbox"
                                checked={review.repair}
                                onChange={(e) => preview({ ...review, repair: e.target.checked, design:{...review.design,visual:e.target.checked && review.design.visual} })}
                              />{' '}
                              {review.design.mode==='Director'?'Allow one design review or structural repair':'Allow one correction if planning checks fail'}
                            </label>
                            {review.research.web && (
                              <>
                                <div className="rs-extra">
                                  {formats.map((k) => (
                                    <button
                                      key={k}
                                      type="button"
                                      aria-pressed={review.targets.includes(k)}
                                      onClick={() =>
                                        preview({
                                          ...review,
                                          targets: review.targets.includes(k)
                                            ? review.targets.filter((t) => t !== k)
                                            : [...review.targets, k],
                                        })
                                      }
                                    >
                                      {k}
                                    </button>
                                  ))}
                                </div>
                                {!!review.targets.length && (
                                  <>
                                    <label>
                                      Public media topic
                                      <input
                                        type="text"
                                        maxLength={100}
                                        placeholder="Subject or location"
                                        value={review.keywords}
                                        onChange={(e) => preview({ ...review, keywords: e.target.value })}
                                      />
                                    </label>
                                    <p>
                                      {scouting
                                        ? 'You can edit or skip the proposed searches for each card before they run. Up to five image briefs with two optional retries each, plus one video and one PDF search. Previews can contact third-party hosts.'
                                        : 'Media search off. Use 2–100 public characters without URLs, email or long numbers.'}
                                    </p>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        )}
                        {deepSeek && review.research.web && (review.research.board || review.agent) && (
                          <p>
                            Includes one retry if DeepSeek skips search or returns no matching citations.
                          </p>
                        )}
                      </>
                    )}
                    {review.refining && (
                      <p>
                        Revising the selected result shown below.{' '}
                        {review.agent &&
                          'The agent uses the previous draft and its public references, searches for updates and rechecks the revision.'}{' '}
                        No changes are saved until you approve.
                      </p>
                    )}
                    {review.research.web && (
                      <p>
                        <b>Live web search.</b> {title} may send queries based on your prompt and
                        attachments to search providers. Additional charges may apply.
                      </p>
                    )}
                    {!review.agent && baseExtra.length > 0 && (
                      <p>
                        For each missing format ({baseExtra.join(', ')}), a separate {title} web search uses
                        your brief without additional card text, history or snapshots.
                      </p>
                    )}
                    {review.research.board && (
                      <p>Review the proposed layout before saving. Existing content stays intact.</p>
                    )}
                    {!!review.research.visuals.length && (
                      <div className="rv-preview">
                        {review.research.visuals.map((v, i) => (
                          <figure key={i}>
                            <img src={v.data} alt={v.label} />
                            <figcaption>
                              [V{i + 1}] {v.label}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}
                    {review.truncated && (
                      <p>Some sources were shortened or omitted. Select fewer cards for more detail.</p>
                    )}
                    {!!review.input.context && (
                      <details>
                        <summary>
                          {review.refining ? 'Selected result and context' : 'Card text'} (
                          {review.input.context.length.toLocaleString()} characters)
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
                ) : originalTurn ? (
                  <ResearchCompare original={originalTurn} proposal={candidate} />
                ) : (
                  <>
                    {!pending && !base && drawer === '' && !turns.length && (
                      <div className="rs-intro">
                        <strong>{loaded ? 'What are you researching?' : 'Opening conversation…'}</strong>
                        <div className="rs-caption">
                          Choose Tools for web search, visuals or a new board.
                        </div>
                      </div>
                    )}
                    {!pending && !base && (drawer === 'ideas' || (!turns.length && !drawer)) && (
                      <button className="rs-sample" onClick={sample}>
                        <PanelsTopLeft size={17} />
                        <span>
                          <strong>Why is Singapore getting hacked?</strong>
                          <small>Sample board · 7-minute explainer · No key needed</small>
                        </span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    )}
                    {turns.map((turn, i) => (
                      <article key={i} className="rs-turn">
                        <div className="rs-question">{turn.question}</div>
                        <div className="rs-caption">
                          {turn.model} · {turn.page}
                          {!!turn.links?.length && ' · ' + countSources({ links: turn.links })}
                          {turn.revision ? ' · Revision ' + turn.revision : ''}
                        </div>
                        {turn.parentResult && turns.some((t) => t.resultId === turn.parentResult) && (
                          <details>
                            <summary>Compare versions</summary>
                            <ResearchCompare
                              original={turns.find((t) => t.resultId === turn.parentResult)!}
                              proposal={turn}
                            />
                          </details>
                        )}
                        {turn.agent && <AgentLog report={turn.agent} links={turn.links || []} />}
                        {turn.brief && (
                          <details>
                            <summary>Research brief</summary>
                            <div>{Object.values(turn.brief).join(' · ')}</div>
                          </details>
                        )}
                        {!!turn.issues?.length && <div className="rs-caption">{turn.issues.join(' ')}</div>}
                        <div className="rs-answer">
                          <ResearchText value={turn.answer} links={turn.links} />
                        </div>
                        {!!turn.links?.length && (
                          <details>
                            <summary>Web sources ({turn.links.length})</summary>
                            <div>
                              {turn.links.map((s, i) => (
                                <a
                                  className="rv-link"
                                  key={i}
                                  href={s.url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  [W{i + 1}] {s.title}
                                </a>
                              ))}
                            </div>
                          </details>
                        )}
                        {!!turn.sources.length && (
                          <details>
                            <summary>Sources ({turn.sources.length})</summary>
                            <div>{turn.sources.join('\n')}</div>
                          </details>
                        )}
                        <div className="rs-options">
                          <button disabled={pending} onClick={() => target(turn)}>
                            <Sparkles size={14} />
                            Refine result
                          </button>
                          <button
                            onClick={() => saveNote(turn.question.slice(0, 96), noteBody(turn))}
                            title={'Add note to ' + page}
                          >
                            <StickyNote size={14} />
                            Add note
                          </button>
                          <button
                            disabled={pending}
                            onClick={async () => {
                              wait(true)
                              try {
                                inspect(turn)
                              } catch (e) {
                                report(e instanceof Error ? e.message : 'Unable to create page.')
                              } finally {
                                wait(false)
                              }
                            }}
                          >
                            <PanelsTopLeft size={14} />
                            Preview board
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
                        {preparing ? 'Preparing preview…' : progress || 'Waiting for ' + title + '…'}
                      </div>
                    )}
                  </>
                )}
              </div>
              {base && !review && (
                <div className="rs-revise">
                  {pending ? (
                    <span role="status">{preparing ? 'Preparing review…' : progress || 'Revising…'}</span>
                  ) : (
                    <>
                      <button onClick={() => target()}>
                        {candidate ? 'Discard revision' : 'Cancel refinement'}
                      </button>
                      {proposals.length > 1 && (
                        <button
                          onClick={() => {
                            propose(proposals.slice(0, -1))
                            report('')
                          }}
                        >
                          Previous draft
                        </button>
                      )}
                      {candidate && (
                        <button className="primary" onClick={approve} disabled={!!draft.trim()}>
                          Approve revision
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
              {base && !review && (
                <div className="rs-status">
                  Selected result only · {current === 'none' ? 'No cards' : 'Plus chosen context'} · Earlier
                  chat excluded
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
              <button onClick={() => assembly(text)}>
                <GitBranch />
                Create Story Assembly from interviews
              </button>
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
      {photos && expanded && chat ? null : review && expanded && chat ? (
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
            {(review.research.board ? 'Research with ' : 'Send to ') +
              (review.choice ? review.label : title)}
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
            maxLength={base && chat ? 3500 : 4000}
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
                  ? preparing
                    ? 'Preparing preview…'
                    : 'Waiting for reply…'
                  : base
                    ? 'Describe what to change…'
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
              title={
                chat && base
                  ? 'Review refinement'
                  : storyIntent(text)
                    ? 'Plan Story Assembly'
                    : chat
                      ? ai
                        ? 'Review message'
                        : 'Set up research chat'
                      : 'Build workflow'
              }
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
