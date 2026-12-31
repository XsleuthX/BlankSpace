import { Other } from './OtherOptions'
import { checkItems, excerpt } from './capture'
import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Clapperboard,
  Clock3,
  Copy,
  FileText,
  Image as ImageIcon,
  Link2,
  Minus,
  Play,
  Plus,
  Search,
  ShieldCheck,
  ShieldQuestion,
  Unlink2,
  X,
} from 'lucide-react'
import { branch, titleOf, type Board, type Card } from './model'
import {
  citation,
  clock,
  durationLabel,
  evidenceFor,
  evidenceOptions,
  nodeSummary,
  positive,
  progress,
  readingTime,
  readRange,
  scenePlan,
  shotPrompt,
  taskPatch,
  taskRows,
  text,
  withMeta,
  type Task,
} from './nodes'
import './nodes.css'

type Props = {
  c: Card
  b: Board
  change: (patch: Partial<Card>, field?: string) => void
  action: (name: string, id: string) => void
}

function CopyText({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState('')
  const [manual, setManual] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(value)
      setManual(false)
    } catch {
      setManual(true)
    }
  }
  const success = !!value && copied === value && !manual
  return (
    <>
      <button className="nf-action" type="button" disabled={!value} onClick={copy}>
        {success ? <Check size={15} /> : <Copy size={15} />}
        {success ? 'Copied' : label}
      </button>
      {manual && (
        <label>
          Copy the selected text
          <textarea autoFocus readOnly rows={3} value={value} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}

function TaskFields({ c, change }: Props) {
  const rows = taskRows(c)
  const { complete, total, percent } = progress(c)
  const list = useRef<HTMLDivElement>(null)
  function save(items: Task[], focus?: number, field?: string) {
    change(taskPatch(c, items), field)
    if (focus != null)
      requestAnimationFrame(() => list.current?.querySelectorAll('textarea')[focus]?.focus())
  }
  function add(index: number) {
    const next = rows.slice()
    next.splice(index, 0, { text: '', done: false })
    save(next, index)
  }
  function move(i: number, j: number) {
    if (j < 0 || j >= rows.length) return
    const next = rows.slice()
    next.splice(j, 0, ...next.splice(i, 1))
    save(next, j)
  }
  return (
    <div className="nf-section">
      <div className="nf-line">
        <strong>Checklist</strong>
        <small>
          {complete} of {total} done
        </small>
      </div>
      <progress className="nf-progress" aria-label="Task progress" max="100" value={percent} />
      <div ref={list} className="nf-rows">
        {rows.map((row, i) => (
          <div key={i} className={'nf-item' + (row.done ? ' nf-done' : '')}>
            <input
              type="checkbox"
              checked={row.done}
              aria-label={'Complete item ' + (i + 1)}
              onChange={() => save(rows.map((r, j) => (i === j ? { ...r, done: !r.done } : r)))}
            />
            <textarea
              aria-label={'Task ' + (i + 1)}
              rows={row.text.length > 40 || row.text.includes('\n') ? 2 : 1}
              autoFocus={i === 0 && rows.length === 1 && !row.text}
              onPaste={(e) => {
                const raw = e.clipboardData.getData('text/plain').trim()
                if (!raw.includes('\n') || row.text) return
                e.preventDefault()
                const imported = taskRows({ ...c, body: checkItems(raw) })
                save([...rows.slice(0, i), ...imported, ...rows.slice(i + 1)], i + imported.length - 1)
              }}
              placeholder="New task"
              value={row.text}
              onChange={(e) =>
                save(
                  rows.map((r, j) => (i === j ? { ...r, text: e.target.value } : r)),
                  undefined,
                  'task-' + i,
                )
              }
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  add(i + 1)
                }
                if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                  e.preventDefault()
                  move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                }
              }}
            />
            {total > 1 && (
              <div className="nf-step">
                <button disabled={i === 0} title="Move item up" onClick={() => move(i, i - 1)}>
                  <ChevronUp size={15} />
                </button>
                <button disabled={i === total - 1} title="Move item down" onClick={() => move(i, i + 1)}>
                  <ChevronDown size={15} />
                </button>
              </div>
            )}
            <button
              title="Remove item"
              onClick={() =>
                save(
                  rows.filter((_, j) => i !== j),
                  Math.max(0, i - 1),
                )
              }
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className="nf-line">
        <button className="nf-action" onClick={() => add(total)}>
          <Plus size={15} />
          Add item
        </button>
        <button
          className="nf-subtle"
          onClick={() => save(rows.map((r) => ({ ...r, done: complete !== total })))}
        >
          {complete === total ? 'Reopen all' : 'Complete all'}
        </button>
      </div>
    </div>
  )
}

function RangeFields({ c, b, action, change }: Props) {
  const [draft, setDraft] = useState<[string, string]>()
  const values = draft || [clock(c.start), clock(c.end)]
  const duration = positive(c, 'duration')
  const result = readRange(values[0], values[1], duration)
  const source = text(c, 'sourceId')
  const linked = source && source !== c.id && b.cards.some((n) => n.id === source)
  const playable = c.mediaType === 'audio' || c.mediaType === 'video'
  function apply() {
    if (!draft || typeof result === 'string') return
    change(result, 'range')
    setDraft(undefined)
  }
  return (
    <div
      className="nf-section"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) apply()
      }}
    >
      <div className="nf-line">
        <strong>Source range</strong>
        {typeof result !== 'string' && result.end != null && result.start != null && (
          <small>{durationLabel(result.end - result.start)}</small>
        )}
      </div>
      <div className="nf-pair">
        {['In', 'Out'].map((field, i) => (
          <label key={field}>
            {field}
            <input
              type="text"
              placeholder="00:00.000"
              value={values[i]}
              spellCheck={false}
              aria-invalid={!!draft && typeof result === 'string'}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  apply()
                }
                if (draft && e.key === 'Escape') {
                  e.stopPropagation()
                  setDraft(undefined)
                }
              }}
              onChange={(e) => setDraft(i ? [values[0], e.target.value] : [e.target.value, values[1]])}
            />
          </label>
        ))}
      </div>
      {typeof result === 'string' ? (
        <small className="nf-error" role="alert">
          {result}
        </small>
      ) : (
        <small>Enter seconds or HH:MM:SS.mmm{duration ? ' · Source ' + clock(duration) : ''}</small>
      )}
      {draft ? (
        <div className="nf-line">
          <button className="nf-action" disabled={typeof result === 'string'} onClick={apply}>
            <Check size={15} />
            Apply range
          </button>
          <button className="nf-subtle" onClick={() => setDraft(undefined)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="nf-links">
          {playable && (
            <button className="nf-action" onClick={() => action('Play', c.id)}>
              <Play size={14} />
              Play
            </button>
          )}
          {linked && (
            <button className="nf-action" onClick={() => action('Reveal', source)}>
              <ArrowUpRight size={15} />
              Find source
            </button>
          )}
          {(c.start != null || c.end != null) && (
            <button className="nf-subtle" onClick={() => change({ start: undefined, end: undefined })}>
              Clear range
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Evidence({ c, b, action }: Props) {
  const [search, setSearch] = useState('')
  const [chosen, choose] = useState('')
  const linked = evidenceFor(b, c.id)
  const exclude = new Set([c.id, ...linked.map((item) => item.card.id)])
  const options = evidenceOptions(b.cards, exclude, search)
  const target = options.find((item) => item.id === chosen)
  function connect(name: string) {
    if (!target) return
    action(name, target.id)
    choose('')
    setSearch('')
  }
  return (
    <div className="nf-section">
      <div className="nf-line">
        <strong>Evidence</strong>
        <small>{linked.length} linked</small>
      </div>
      {linked.map(({ id, card, supports }) => (
        <div key={id} className="nf-line nf-linkrow">
          <button onClick={() => action('Reveal', card.id)} title={'Reveal ' + titleOf(card)}>
            <ArrowUpRight size={15} />
            <span>
              <small className={supports ? 'nf-positive' : 'nf-negative'}>
                {supports ? 'Supports' : 'Contradicts'}
              </small>
              {titleOf(card)}
            </span>
          </button>
          <button title="Unlink evidence" onClick={() => action('Unlink evidence', card.id)}>
            <Unlink2 size={15} />
          </button>
        </div>
      ))}
      {b.cards.length > exclude.size ? (
        <>
          {b.cards.length > 12 && (
            <label className="nf-search">
              <Search size={15} />
              <input
                type="search"
                value={search}
                aria-label="Search for evidence"
                placeholder="Search cards"
                onChange={(e) => {
                  setSearch(e.target.value)
                  choose('')
                }}
              />
            </label>
          )}
          {options.length === 60 && b.cards.length - exclude.size > 60 && (
            <small>Showing the first 60 results. Search to narrow the list.</small>
          )}
          <select
            aria-label="Evidence card"
            value={target?.id || ''}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{options.length ? 'Choose a card…' : 'No matching cards'}</option>
            {options.map((n) => (
              <option key={n.id} value={n.id}>
                {n.kind} · {titleOf(n).slice(0, 65)}
              </option>
            ))}
          </select>
          <div className="nf-pair">
            <button className="control" disabled={!target} onClick={() => connect('Support')}>
              <Plus size={15} />
              Supports
            </button>
            <button className="control" disabled={!target} onClick={() => connect('Contradict')}>
              <Minus size={15} />
              Contradicts
            </button>
          </div>
        </>
      ) : (
        !linked.length && <small>Add a source, quote or another card to link evidence.</small>
      )}
    </div>
  )
}

function SceneFields({ c, b, action }: Props) {
  const { shots, total, fallback } = scenePlan(b, c)
  const target = positive(c, 'duration')
  const delta = target ? total - target : 0
  return (
    <div className="nf-section">
      <div className="nf-line">
        <strong>Shots · {shots.length}</strong>
        <small>{clock(total)} total</small>
      </div>
      {!!shots.length && !!target && (
        <>
          <progress
            className="nf-progress"
            aria-label="Planned duration used"
            max={target}
            value={Math.min(total, target)}
          />
          <small className={delta > 0 ? 'nf-error' : ''}>
            {Math.abs(delta) < 0.001
              ? 'On target'
              : durationLabel(Math.abs(delta)) + (delta > 0 ? ' over target' : ' remaining')}
          </small>
        </>
      )}
      {fallback > 0 && <small>{fallback} using the 5 s First Cut default.</small>}
      <div className="nf-rows">
        {shots.map((shot, i) => (
          <button key={shot.id} className="nf-shot" onClick={() => action('Reveal', shot.id)}>
            <small>{String(i + 1).padStart(2, '0')}</small>
            <span>{titleOf(shot)}</span>
            <small>{durationLabel(positive(shot, 'duration') || 5)}</small>
            <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
      <button className="nf-action" onClick={() => action('Add shot', c.id)}>
        <Plus size={15} />
        Add shot
      </button>
    </div>
  )
}

function ShotFields({ c, b, change, action }: Props) {
  const blocked = branch(b.cards, [c.id])
  const scenes = b.cards.filter((n) => n.kind === 'scene' && !blocked.has(n.id))
  const prompt = shotPrompt(c)
  return (
    <>
      {!!scenes.length && (
        <label>
          Scene
          <select
            value={scenes.some((n) => n.id === c.parentId) ? c.parentId : ''}
            onChange={(e) => action('Parent', e.target.value)}
          >
            <option value="">No scene</option>
            {scenes.map((n) => (
              <option key={n.id} value={n.id}>
                {titleOf(n)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="nf-links">
        {[
          [1920, 1080],
          [1080, 1920],
          [1080, 1080],
        ].map(([width, height], i) => (
          <button
            className="nf-preset"
            key={i}
            onClick={() => change(withMeta(c, { width, height }))}
            title={width + ' × ' + height}
            aria-pressed={positive(c, 'width') === width && positive(c, 'height') === height}
          >
            {['16:9', '9:16', '1:1'][i]}
          </button>
        ))}
      </div>
      {prompt !== c.body && (
        <button className="nf-action" onClick={() => change({ body: prompt })}>
          <Plus size={15} />
          Append camera details to prompt
        </button>
      )}
    </>
  )
}

function Palette({ c, change }: Props) {
  const hex = [...c.body.matchAll(/#[\da-f]{6}/gi)]
  return (
    <div className="nf-swatches">
      {hex.map(({ 0: color, index }, i) => (
        <label key={i} title={color}>
          <input
            type="color"
            value={color}
            aria-label={'Swatch ' + (i + 1)}
            onChange={(e) =>
              change(
                { body: c.body.slice(0, index) + e.target.value + c.body.slice(index + 7) },
                'palette-' + i,
              )
            }
          />
        </label>
      ))}
      <button title="Add swatch" onClick={() => change({ body: (c.body + ' #7053e8').trim() })}>
        <Plus size={16} />
      </button>
    </div>
  )
}

type NumericProps = {
  label: string
  hint?: string
  value?: number
  integer?: boolean
  max?: number
  save: (value?: number) => void
}
function Numeric({ label, hint, value, integer, max, save }: NumericProps) {
  const [invalid, setInvalid] = useState(false)
  return (
    <label>
      {label}
      <input
        key={value ?? 'unset'}
        type="number"
        min={integer ? 1 : 0.001}
        max={max}
        step={integer ? 1 : 0.001}
        placeholder={hint}
        defaultValue={value}
        aria-invalid={invalid}
        onInput={(e) => setInvalid(!e.currentTarget.validity.valid)}
        onBlur={(e) => {
          const input = e.currentTarget
          if (!input.validity.valid) {
            setInvalid(true)
            return
          }
          const next = input.value ? input.valueAsNumber : undefined
          if (next !== value) save(next)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      {invalid && (
        <small className="nf-error">
          Enter {integer ? 'a whole' : 'a positive'} number{max ? ' up to ' + max : ''}.
        </small>
      )}
    </label>
  )
}

export function NodeFields(props: Props) {
  const { c, change } = props
  const set = (key: string, value: unknown) => change(withMeta(c, { [key]: value }), key)
  const input = (label: string, key: string, placeholder = '', type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        value={text(c, key)}
        placeholder={placeholder}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  )
  const number = (label: string, key: string, hint = '', integer = false, max?: number) => (
    <Numeric
      key={key}
      label={label}
      hint={hint}
      integer={integer}
      max={max}
      value={positive(c, key)}
      save={(v) => set(key, v)}
    />
  )
  function select(label: string, key: string, options: string[], fallback = '') {
    const value = text(c, key) || fallback
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => set(key, e.target.value)}>
          {!fallback && <option value="">Not set</option>}
          {value && !options.includes(value) && <option>{value}</option>}
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
    )
  }
  const area = (label: string, key: string, rows = 3) => (
    <label>
      {label}
      <textarea rows={rows} value={text(c, key)} onChange={(e) => set(key, e.target.value)} />
    </label>
  )
  const body = (label: string, rows = 4) => (
    <label>
      {label}
      <textarea
        rows={rows}
        value={c.body}
        autoFocus={!c.title && !c.body && ['question', 'quote', 'claim', 'story', 'clip'].includes(c.kind)}
        placeholder={
          c.kind === 'quote' || c.kind === 'clip' ? 'Paste text or a single timed subtitle cue…' : undefined
        }
        onPaste={(e) => {
          if (c.body || !['quote', 'clip'].includes(c.kind)) return
          const data = excerpt(e.clipboardData.getData('text/plain'))
          if (data.start == null) return
          e.preventDefault()
          change(data)
        }}
        onChange={(e) => change({ body: e.target.value }, 'body')}
      />
    </label>
  )
  const date = (label: string, key: string) => input(label, key, '', 'date')
  const speaker = (
    <label>
      Speaker
      <input value={c.speaker || ''} onChange={(e) => change({ speaker: e.target.value }, 'speaker')} />
    </label>
  )
  const translation = (
    <label>
      Translation
      <textarea
        rows={3}
        value={c.translation || ''}
        onChange={(e) => change({ translation: e.target.value }, 'translation')}
      />
    </label>
  )
  const rights = (
    <>
      {input('Credit', 'credit', 'Creator or provider')}
      {select('Usage rights', 'rights', ['To check', 'Cleared', 'Restricted', 'Do not use'])}
      {input('Licence or restrictions', 'licence')}
    </>
  )
  function fields() {
    switch (c.kind) {
      case 'task':
        return (
          <>
            <TaskFields {...props} />
            <Other>
              {input('Assignee', 'assignee')}
              <div className="nf-pair">
                {date('Due date', 'dueDate')}
                {select('Priority', 'priority', ['Low', 'Normal', 'High', 'Urgent'], 'Normal')}
              </div>
            </Other>
          </>
        )
      case 'question':
        return (
          <>
            {body('Question or context', 3)}
            {select('Status', 'questionStatus', ['Open', 'Researching', 'Answered', 'Deferred'], 'Open')}
            {area('Answer', 'answer', 4)}
            <Other>{input('Assigned to', 'assignee')}</Other>
          </>
        )
      case 'claim':
        return (
          <>
            {body('Statement to check', 3)}
            {select(
              'Verification',
              'verification',
              ['Unchecked', 'Checking', 'Verified', 'Disputed', 'False', 'Inconclusive'],
              'Unchecked',
            )}
            <Evidence {...props} />
            <Other>
              {area('Verification notes', 'verificationNotes')}
              <div className="nf-pair">
                {input('Checked by', 'checkedBy')}
                {date('Checked on', 'checkedOn')}
              </div>
            </Other>
          </>
        )
      case 'reference':
      case 'source':
      case 'pdf': {
        const cite = citation(c)
        return (
          <>
            {body(
              c.meta?.palette ? 'Palette colours' : c.kind === 'reference' ? 'Reference notes' : 'Excerpt',
            )}
            {c.kind==='pdf' && !!c.meta?.researchSource && select('Source review','verification',['Unchecked','Reviewing','Useful','Disputed','Off topic'],'Unchecked')}
            {!!c.meta?.palette && <Palette {...props} />}
            <Other>
              {input('Author or creator', 'creator')}
              {input('Publication', 'publication', 'Outlet or publisher')}
              <div className="nf-pair">
                {date('Published', 'publishedOn')}
                {date('Accessed', 'accessedOn')}
              </div>
              {c.kind !== 'source' && number('Page', 'page', '1', true)}
              {input('Attribution', 'attribution')}
              <div className="nf-section">
                <strong>Citation</strong>
                <div className="nf-cite">{cite || 'Add a title, link or author.'}</div>
                <CopyText value={cite} label="Copy citation" />
              </div>
              {area('Research notes', 'notes')}
            </Other>
          </>
        )
      }
      case 'quote':
      case 'clip':
      case 'story': {
        const story = c.kind === 'story'
        const read = readingTime(c.body)
        return (
          <>
            {body(story ? 'Script' : c.kind === 'quote' ? 'Quotation' : 'Clip transcript', 5)}
            {story && (
              <>
                <div className="nf-read">
                  <Clock3 size={15} /> Estimated read · {clock(read.seconds)}
                  <small>
                    {read.words} words · {read.han} Han characters
                  </small>
                  <small>At 150 words or 240 Han characters per minute.</small>
                </div>
                {select('Story role', 'storyRole', [
                  'Voiceover',
                  'Interview',
                  'Natural sound',
                  'On-screen text',
                  'Transition',
                ])}
              </>
            )}
            {speaker}
            {c.kind === 'clip' && <RangeFields {...props} />}
            <Other>
              {translation}
              {c.kind !== 'clip' && <RangeFields {...props} />}
              {input('Attribution', 'attribution')}
              {area('Producer notes', 'notes')}
            </Other>
          </>
        )
      }
      case 'scene':
        return (
          <>
            {body('Scene description')}
            <Other>
              {input('Location', 'location')}
              <div className="nf-pair">
                {select('Time of day', 'timeOfDay', ['Dawn', 'Day', 'Dusk', 'Night'])}
                {number('Target seconds', 'duration')}
              </div>
            </Other>
            <SceneFields {...props} />
            <Other>
              {select('Scene status', 'sceneStatus', ['Planned', 'In production', 'Filmed', 'Edited'])}
            </Other>
          </>
        )
      case 'shot':
        return (
          <>
            {body('Shot prompt', 5)}
            {number('Duration (s)', 'duration', '5')}
            <Other>
              <div className="nf-pair">
                {select('Shot size', 'shotSize', [
                  'Extreme wide',
                  'Wide',
                  'Full',
                  'Medium wide',
                  'Medium',
                  'Medium close-up',
                  'Close-up',
                  'Extreme close-up',
                  'Insert',
                ])}
                {select('Angle', 'cameraAngle', [
                  'Eye level',
                  'High angle',
                  'Low angle',
                  'Overhead',
                  'Over the shoulder',
                  'Dutch angle',
                  'POV',
                ])}
                {select('Movement', 'cameraMove', [
                  'Static',
                  'Handheld',
                  'Pan',
                  'Tilt',
                  'Push in',
                  'Pull out',
                  'Tracking',
                  'Orbit',
                  'Crane',
                  'Zoom',
                ])}
                {input('Lens', 'lens', '35 mm')}
                {select('Status', 'productionStatus', ['Planned', 'Ready', 'Filmed', 'Approved', 'Retake'])}
                {number('Width (px)', 'width', '1280', true, 16384)}
                {number('Height (px)', 'height', '720', true, 16384)}
              </div>
              <ShotFields {...props} />
            </Other>
          </>
        )
      case 'image':
        return (
          <>
            {body('Caption', 3)}
            <Other>
              {area('Alternative text', 'altText', 2)}
              {input('Location', 'location')}
              {date('Captured', 'recordedOn')}
              {rights}
            </Other>
          </>
        )
      case 'audio':
      case 'video':
        return (
          <>
            {body('Transcript or description')}
            <Other>
              {speaker}
              {translation}
              <div className="nf-pair">
                {number('Duration (s)', 'duration')}
                {c.kind === 'video'
                  ? number('Frame rate', 'frameRate', '25')
                  : number('Sample rate (Hz)', 'sampleRate', '48000', true)}
              </div>
              <RangeFields {...props} />
              {date('Recorded', 'recordedOn')}
              {rights}
            </Other>
          </>
        )
      default:
        return body('Content')
    }
  }
  return <div className="nf-fields">{fields()}</div>
}

export function NodeSummary({ c }: { c: Card }) {
  if (c.meta?.legacyText || c.meta?.cover) return null
  if (c.kind === 'task') {
    const { complete, total, percent } = progress(c)
    const side = [text(c, 'priority'), text(c, 'assignee'), text(c, 'dueDate')].filter(Boolean).join(' · ')
    return (
      <div className="nf-summary nf-task" title={nodeSummary(c)}>
        <progress className="nf-progress" max={100} value={percent} aria-label="Checklist progress" />
        <span>
          {complete}/{total}
          {side && ' · ' + side}
        </span>
      </div>
    )
  }
  const source = c.kind === 'quote' || c.kind === 'clip'
  const summary = source
    ? [c.speaker, text(c, 'attribution'), text(c, 'assetName')]
        .filter((v) => v && v !== c.title)
        .join(' · ')
    : nodeSummary(c)
  if (!summary) return null
  const Icon = source
    ? FileText
    : c.kind === 'claim'
      ? text(c, 'verification') === 'Verified'
        ? ShieldCheck
        : ShieldQuestion
      : c.kind === 'question'
        ? CircleHelp
        : c.kind === 'shot' || c.kind === 'scene'
          ? Clapperboard
          : c.kind === 'image'
            ? ImageIcon
            : c.kind === 'source' || c.kind === 'reference'
              ? Link2
              : c.kind === 'pdf'
                ? FileText
                : Clock3
  return (
    <div className="nf-summary" title={summary}>
      <Icon size={13} />
      <span>{summary}</span>
    </div>
  )
}
