import { useEffect, useState } from 'react'
import {
  Sparkles,
  Play,
  FileCheck2,
  ListFilter,
  Workflow,
  Download,
  Check,
  RotateCcw,
  FileInput,
  Eye,
  ClipboardCheck,
  GitBranch,
  Trash2,
  Pencil,
  Settings2,
} from 'lucide-react'
import { viewName, steps, scope, outputName } from './workflow'
import { type Board, type Flow, type Plan, type Output, kinds, titleOf } from './model'
const examples = [
  'Import Transcriber, show only quotes in a table, export to First Cut',
  'Read First Cut as a mood board and send to Transcriber',
  'Mind map of Tokyo: Night trains, Food, Street portraits',
  '只看镜头，生成表格并导出 CSV',
]
type Props = {
  assembly:()=>void
  board: Board
  choose: (s: string) => void
  update: (f?: Flow) => void
  run: () => void
  result: () => void
  connect: (step?: boolean) => void
  pick: () => void
  sel: string[]
}
export function FlowPanel({ board: b, update, run, result, choose, pick, connect, assembly, sel }: Props) {
  const f = b.flow
  const [config, configure] = useState(false)
  useEffect(() => configure(false), [f?.prompt])
  if (!f)
    return (
      <div className="flowArea">
        <section className="startFlow">
          <Workflow size={35} />
          <h2>Build a workflow</h2>
          <p>
            Describe a sequence in the prompt bar or start with an example. Review the steps before
            anything runs.
          </p>
          <button onClick={() => connect()}>
            <FileInput />
            Connect Transcriber
          </button>
          <button onClick={assembly}><Sparkles/>Create Story Assembly</button>
          {examples.map((s) => (
            <button key={s} onClick={() => choose(s)}>
              <GitBranch />
              {s}
            </button>
          ))}
        </section>
      </div>
    )
  const plan = f.plan,
    keys = steps(f),
    index = f.step,
    current = keys[index],
    done = index >= keys.length
  const names: Record<string, [typeof Eye, string, string]> = {
    input: [
      FileInput,
      f.input ? 'Import ' + outputName[f.input] : 'Read ' + (f.inputIds.length ? 'selection' : 'board'),
      f.input === 'transcriber'
        ? 'Connect or use JSON'
        : f.input
          ? 'Choose a project JSON file'
          : scope(b, f).length + ' cards',
    ],
    analyze: [Sparkles, 'AI plan', 'Check imported text'],
    filter: [ListFilter, 'Filter cards', plan.filters.join(', ')],
    draft: [Sparkles, 'Add notes', plan.notes.length + ' proposed'],
    view: [Eye, 'Build view', viewName[plan.view]],
    review: [ClipboardCheck, 'Review output', 'Human approval'],
    firstcut: [Download, 'First Cut', 'New storyboard JSON'],
    transcriber: [Download, 'Transcriber', 'New Story JSON'],
    csv: [Download, 'CSV', 'Spreadsheet download'],
  }
  const reset = (f: Flow) =>
    update({ ...f, plan: f.analyze ? { ...f.plan, notes: [] } : f.plan, step: 0, log: [], ids: [] })
  const edit = (p: Partial<Plan>) => reset({ ...f, plan: { ...plan, ...p } })
  const pickSet = new Set(f.ids)
  const items = b.cards.filter((c) => pickSet.has(c.id))
  return (
    <div className="flowArea">
      <section className="flowShell">
        <div className="flowHead">
          <div>
            <small>
              {f.provider} · {done ? 'Completed' : 'Step ' + (index + 1) + ' of ' + keys.length}
            </small>
            <h2>{plan.title}</h2>
          </div>
          <div className="inline">
            <button className="control" onClick={assembly}><Sparkles/>Story Assembly</button>
            <button onClick={() => configure(!config)} className="control">
              <Settings2 /> {config ? 'Close' : 'Configure'}
            </button>
            <button
              title="Restart workflow"
              onClick={() => {
                if (
                  !index ||
                  confirm(
                    'Restart from the first step? Previously created cards will stay on your board.',
                  )
                )
                  reset(f)
              }}
            >
              <RotateCcw />
            </button>
            <button title="Remove workflow" onClick={() => update(undefined)}>
              <Trash2 />
            </button>
          </div>
        </div>
        <p className="brief">
          {f.prompt}{' '}
          <button title="Revise prompt" onClick={() => choose(f.prompt)}>
            <Pencil size={15} />
          </button>
        </p>
        {config && (
          <div className="config">
            <p>Editing the plan resets progress. Existing cards stay on the board.</p>
            <div className="fields">
              <label>
                Source
                <select
                  value={f.input || (f.inputIds.length ? 'selected' : 'board')}
                  onChange={(e) =>
                    reset({
                      ...f,
                      input: ['board', 'selected'].includes(e.target.value)
                        ? undefined
                        : (e.target.value as any),
                      inputIds: e.target.value === 'selected' ? sel : [],
                    })
                  }
                >
                  <option value="board">Current board</option>
                  {(sel.length > 0 || f.inputIds.length > 0) && (
                    <option value="selected">Selected cards</option>
                  )}
                  <option value="transcriber">Transcriber · live or JSON</option>
                  <option value="firstcut">First Cut JSON</option>
                </select>
              </label>
              <label>
                Result
                <select
                  value={plan.view}
                  onChange={(e) => edit({ view: e.target.value as Plan['view'] })}
                >
                  {(['canvas', 'table', 'mood', 'map'] as const).map((k) => (
                    <option key={k} value={k}>
                      {viewName[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={!!f.analyze}
                onChange={(e) =>
                  reset({ ...f, analyze: e.target.checked, plan: { ...plan, notes: [] } })
                }
              />
              Ask the configured AI after reading cards
            </label>
            <label>Keep card types · empty includes all</label>
            <div className="wrap">
              {kinds.map((k) => (
                <button
                  key={k}
                  className={plan.filters.includes(k) ? 'active' : ''}
                  onClick={() => edit({ filters: toggle(plan.filters, k) })}
                >
                  {k}
                </button>
              ))}
            </div>
            <label>Downloads after approval</label>
            <div className="wrap">
              {(Object.keys(outputName) as Output[]).map((k) => (
                <button
                  key={k}
                  className={plan.outputs.includes(k) ? 'active' : ''}
                  onClick={() => edit({ outputs: toggle(plan.outputs, k) })}
                >
                  {outputName[k]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flowGraph">
          {keys.map((k, i) => {
            const [Icon, title, desc] = names[k]
            return (
              <div
                className={'step ' + (i === index ? 'current' : i < index ? 'passed' : '')}
                key={k + i}
              >
                <span className="port" />
                <div>
                  <Icon size={19} />
                  {i < index && <Check size={16} />}
                </div>
                <b>{title}</b>
                <small>{f.log[i] || desc}</small>
              </div>
            )
          })}
        </div>
        {plan.notes.length > 0 && (
          <details open={current === 'draft'}>
            <summary>Proposed notes · {plan.notes.length}</summary>
            {plan.notes.map((n, i) => (
              <div key={i} className="proposal">
                <b>{n.title}</b>
                <p>{n.body}</p>
                {n.sourceIds?.map((id) => (
                  <small key={id}>
                    Source · {b.cards.find((c) => c.id === id)?.title || 'Unknown card'}{' '}
                  </small>
                ))}
              </div>
            ))}
          </details>
        )}
        <div className="runCard">
          <div>
            <h3>{done ? 'Workflow complete' : names[current][1]}</h3>
            <p>
              {done
                ? 'Review the result, or configure a new run.'
                : current === 'input' && f.input
                  ? f.input === 'transcriber'
                    ? 'Select timecoded quotes from an open project or choose a JSON file.'
                    : 'The project will be added to this board. Your original file stays unchanged.'
                  : current === 'analyze'
                    ? 'Check the included cards. AI can propose notes, a layout and downloads. You will review the text before sending it.'
                    : current === 'review'
                      ? 'Confirm the ' +
                        items.length +
                        ' cards before continuing. App handoffs download files for you to import manually.'
                      : current === 'draft'
                        ? 'Check the proposed material. This action adds notes to the canvas.'
                        : Object.hasOwn(outputName, current)
                          ? 'Check the order, then download a file. Back up your open project before importing a new project in the other app.'
                          : 'Each step runs separately. You can undo changes to this board.'}
            </p>
          </div>
          <div className="inline">
            {index > 0 && items.length > 0 && (
              <button className="control" onClick={result}>
                <Eye />
                View result
              </button>
            )}
            {current === 'input' && f.input === 'transcriber' && (
              <button className="primary" onClick={() => connect(true)}>
                <FileInput />
                Connect Transcriber
              </button>
            )}
            {!done && (
              <button
                className={current === 'input' && f.input === 'transcriber' ? 'control' : 'primary'}
                onClick={f.input && current === 'input' ? pick : run}
              >
                {current === 'review' ? <FileCheck2 /> : <Play />}
                {current === 'analyze'
                  ? 'Review AI input'
                  : current === 'review'
                    ? 'Approve'
                    : current === 'input' && f.input
                      ? 'Choose JSON'
                      : Object.hasOwn(outputName, current)
                        ? 'Review export'
                        : 'Run step'}
              </button>
            )}
          </div>
        </div>
        {items.length > 0 && (
          <details>
            <summary>Included cards · {items.length}</summary>
            {items.map((c) => (
              <div className="proposal" key={c.id}>
                {titleOf(c)}
              </div>
            ))}
          </details>
        )}
      </section>
    </div>
  )
}
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((k) => k !== v) : [...arr, v])
export { examples }
