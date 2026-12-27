import {
  card,
  uid,
  kinds,
  type Board,
  type Flow,
  type Output,
  type Plan,
  type Card,
  bounds,
  grid,
} from './model'
export const viewName = {
  canvas: 'Canvas',
  map: 'Mind map',
  table: 'Table',
  mood: 'Mood board',
  flow: 'Workflow',
}
export const outputName = { firstcut: 'First Cut', transcriber: 'Transcriber', csv: 'CSV' }
export function validPlan(p: any): p is Plan {
  return (
    !!p &&
    typeof p.title === 'string' &&
    ['canvas', 'map', 'mood', 'table'].includes(p.view) &&
    Array.isArray(p.filters) &&
    p.filters.every((k: any) => kinds.includes(k)) &&
    Array.isArray(p.outputs) &&
    p.outputs.every((k: any) => typeof k === 'string' && Object.hasOwn(outputName, k)) &&
    Array.isArray(p.notes) &&
    p.notes.length <= 30 &&
    p.notes.every(
      (n: any, i: number) =>
        n &&
        typeof n.title === 'string' &&
        typeof n.body === 'string' &&
        (n.parent == null || (Number.isInteger(n.parent) && n.parent >= 0 && n.parent < i)) &&
        (!n.sourceIds ||
          (Array.isArray(n.sourceIds) && n.sourceIds.every((v: any) => typeof v === 'string'))),
    )
  )
}
export function localPlan(prompt: string): Plan {
  const s = prompt.toLowerCase(),
    outputs: Output[] = [],
    filters: string[] = []
  const view = /mind ?map|思维导图|脑图|心智图|mind-map/.test(s)
    ? 'map'
    : /mood|情绪|视觉板|灵感板/.test(s)
      ? 'mood'
      : /table|csv|表格|清单/.test(s)
        ? 'table'
        : 'canvas'
  const target = s
    .split(/\b(?:to|into|send|export|for|handoff|create a new)\b|发送|导出|交给|转成|送到|生成|给/)
    .slice(1)
    .join(' ')
  if (/first ?cut|storyboard|分镜/.test(target) || /first ?cut (?:draft|export)/.test(s))
    outputs.push('firstcut')
  if (/transcriber|story assembly/.test(target)) outputs.push('transcriber')
  if (/csv/.test(s)) outputs.push('csv')
  if (/\bonly\b|\bfilter\b|只|筛选/.test(s)) {
    for (const [test, list] of [
      [/quote|引语|引述|金句|采访/, ['quote']],
      [/clip|片段/, ['clip']],
      [/shot|镜头/, ['shot']],
      [/image|photo|图片/, ['image']],
      [/task|任务/, ['task']],
      [/note|笔记/, ['note']],
      [/story card|故事卡/, ['story']],
    ] as const)
      if (test.test(s)) filters.push(...list)
  }
  const parts = prompt.split(/[:：\n]/),
    notes: Plan['notes'] = []
  if (parts.length > 1 && !/https?:/i.test(s)) {
    const root =
      parts[0]
        .replace(/^.*?(?:mind ?map|map of|notes? for|plan for|思维导图|脑图)(?: about| for| of)?\s*/i, '')
        .trim() || 'New ideas'
    notes.push({ title: root.slice(0, 160), body: '' })
    for (const line of parts
      .slice(1)
      .join('\n')
      .split(/[,，;；、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 29))
      notes.push({ title: line, body: '', parent: 0 })
  }
  if (
    !inputKind(prompt) &&
    !notes.length &&
    !outputs.length &&
    !filters.length &&
    view === 'canvas' &&
    !/canvas|画布/.test(s)
  )
    throw Error(
      'Local rules understand views and exports. Try “Mind map: Interviews, Evidence, Visuals” or connect a model in Settings for open-ended prompts.',
    )
  return {
    title: (
      notes[0]?.title ||
      viewName[view] +
        (outputs.length ? ' to ' + outputs.map((o) => outputName[o]).join(' + ') : ' workflow')
    ).slice(0, 85),
    view,
    outputs,
    filters,
    notes,
  }
}
export const inputKind = (prompt: string) =>
  /\b(?:import|read|load|from)\s+(?:a |my |the |an? )?(?:saved )?transcriber|(?:读取|导入)\s*transcriber/i.test(
    prompt,
  )
    ? 'transcriber'
    : /\b(?:import|read|load|from)\s+(?:a |my |the |an? )?(?:saved )?first ?cut|(?:读取|导入)\s*first ?cut/i.test(
          prompt,
        )
      ? 'firstcut'
      : undefined
export function steps(f: Flow) {
  return [
    'input',
    ...(f.plan.filters.length ? ['filter'] : []),
    ...(f.analyze ? ['analyze'] : []),
    ...(f.plan.notes.length ? ['draft'] : []),
    'view',
    'review',
    ...f.plan.outputs,
  ]
}
export const scope = (b: Board, f: Flow) => {
  const picked = new Set(f.inputIds)
  return picked.size ? b.cards.filter((c) => picked.has(c.id)) : b.cards
}
export function advance(b: Board, source?: Card[]): Board {
  const f = b.flow!
  const step = steps(f)[f.step],
    pl = f.plan,
    included = new Set(f.ids)
  let ids = f.ids,
    message = '',
    cards = b.cards,
    edges = b.edges
  if (step === 'analyze') throw Error('Review the source cards before requesting an AI plan.')
  if (step === 'input') {
    const chosen = source || scope(b, f)
    ids = chosen.map((c) => c.id)
    message = ids.length + ' cards loaded'
    if (!ids.length && !pl.notes.length) throw Error('Import a project or add cards first.')
  } else if (step === 'filter') {
    ids = cards.filter((c) => included.has(c.id) && pl.filters.includes(c.kind)).map((c) => c.id)
    if (!ids.length) throw Error('No matching cards. Edit the filter or choose another source.')
    message = ids.length + ' matched'
  } else if (step === 'draft') {
    const rect = bounds(cards),
      created = grid(
        pl.notes.map((n) =>
          card({
            title: n.title,
            body: n.body,
            meta: { agent: f.provider, prompt: f.prompt },
            color: '#eee9ff',
          }),
        ),
        3,
      )
    edges = edges.slice()
    created.forEach((c, i) => {
      c.x += cards.length ? rect.x + rect.w + 100 : 0
      c.y += rect.y
      const n = pl.notes[i]
      if (n.parent != null) {
        c.parentId = created[n.parent].id
        edges.push({ id: uid(), from: c.parentId, to: c.id })
      }
      for (const id of new Set(n.sourceIds || []))
        if (included.has(id) && cards.some((n) => n.id === id))
          edges.push({ id: uid(), from: id, to: c.id, label: 'Source' })
    })
    cards = cards.concat(created)
    ids = created.map((c) => c.id)
    message = ids.length + ' notes added'
  } else if (step === 'view') message = viewName[pl.view] + ' prepared'
  else if (step === 'review') message = 'Approved for handoff'
  else if (Object.hasOwn(outputName, step)) message = 'Download requested'
  else return b
  return { ...b, cards, edges, flow: { ...f, ids, step: f.step + 1, log: [...f.log, message] } }
}

// Only material that survived the import and filter steps is eligible for analysis.
export function analysisCards(b: Board) {
  const ids = new Set(b.flow?.ids)
  return b.cards.filter((c) => ids.has(c.id))
}
export function applyAnalysis(b: Board, plan: Plan, provider: string): Board {
  const f = b.flow!
  if (!validPlan(plan) || !f || steps(f)[f.step] !== 'analyze')
    throw Error('The workflow has changed. Request a new plan.')
  const input = analysisCards(b)
  const ids = input.filter((c) => !plan.filters.length || plan.filters.includes(c.kind)).map((c) => c.id)
  if (!ids.length)
    throw Error('This plan has no matching source cards. Change the source or revise the prompt.')
  const allowed = new Set(ids)
  if (plan.notes.some((n) => n.sourceIds?.some((id) => !allowed.has(id))))
    throw Error('A proposed note points outside the reviewed source. Request a new plan.')
  return {
    ...b,
    flow: {
      ...f,
      provider,
      ids,
      step: f.step + 1,
      plan: {
        ...plan,
        filters: f.plan.filters,
        outputs: [...new Set([...f.plan.outputs, ...plan.outputs])],
      },
      log: [...f.log, 'Reviewed ' + input.length + ' cards · kept ' + ids.length],
    },
  }
}
export async function requestPlan(prompt: string, context: Card[]) {
  if (context.some((c) => c.id.length > 200)) throw Error('One card ID exceeds the model input limit.')
  const selected = context.slice(0, 100)
  const data = selected.map((c) => ({
    id: c.id.slice(0, 200),
    kind: c.kind,
    title: c.title.slice(0, 500),
    body: c.body.slice(0, 5000),
  }))
  if (context.length > 100 || JSON.stringify(data).length > 77000)
    throw Error('Select fewer cards for this AI request (max 100 cards and 77,000 characters).')
  const response = await fetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, context: data }),
  })
  const result = await response.json()
  if (!response.ok || !validPlan(result))
    throw Error(result?.error || 'The model returned an invalid plan. Try again.')
  return result as Plan
}
