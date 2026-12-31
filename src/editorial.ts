import type { WebLink } from './personal.mjs'
import { resource, recordKey } from './researchSources'
import { sections } from './researchBoard'
export const spoken = /presenter|narration|voice.?over|旁白|主持|口播/i
export const safety =
  'For cyber stories cover evidence, impact and defensive responses only. Never infer attribution from capability. No attack procedures or usable impersonation materials. Use inert fictional examples for demonstrations.'
export const reviewTask =
  'Run a storytelling pass. Follow one documented person or a clearly labelled hypothetical choice from a concrete opening, through a reversal to a payoff that changes the viewer’s decision. Never invent a real person, dialogue or sensory detail. Build bridges between scenes. Let the audience guess before the expert reveals. Read aloud for rhythm. Preserve a verified case and outcome when available. Avoid list-like narration. Edit the supplied draft before publication. First give one line starting EDIT | with specific changes and remaining risks. Then output a complete revised Markdown draft starting # title. Follow the assignment. Check every part, balance time, remove tangents and repetitions, resolve the opening case on air and close with a concrete decision. Distinguish allegations, proven causes and unknowns. Do not introduce new facts. Preserve exact [R#] markers from the file beside each supported claim and media cue. Give original visual ideas separately from archive leads. Never cite media as proof of unrelated claims. Keep the revised text under 15,000 characters.'
export const frameTask =
  'Keep ## MM:SS–MM:SS scene headings and ### Presenter, ### Evidence, ### Picture (or translations), conversational narration with a strict ceiling of 2 English words per spoken second. Start EACH Picture with TIMING | pause=3 | guest=0 | demo=0 in seconds, replacing zeros with actual durations only where planned. Budget narration AFTER subtracting these. A visible expert is not a guest answer. Give meaningful titles, a viewer choice and payoff. Inside EACH Picture add one separate metadata line in this exact format: FRAME | complete takeaway sentence under 105 characters | TYPE | caption | A | B | C | [R#]. TYPE is FLOW (process), TIME (chronology), VS (contrast) or BAR (comparison). Vary types. Caption under 32 characters. A, B, optional C are short labels under 20 characters. For BAR only, use label=number with plain nonnegative decimal values from one cited source, same units and scope, put units and period in caption. Cite the record supporting the diagram. Dates must name the actual milestone, distinguishing disclosure from occurrence. Do not imply causation. Give useful labels without dates if chronology is uncertain. For VS give only A and B. Use other pipes only in explicit production metadata. Keep actual picture directions too.'
export const auditTask =
  'Fact check the indexed final script in context against public originals. Return one plain line per Q number, in order. Exact format Q1 | MATCH | location and brief supporting passage paraphrase or correction followed by fresh inline web citations. Only use MATCH when every material part is supported by the assigned document, verify the actual passage, include page, section or paragraph and exact numbers. Use RELINK only when the exact line is fully supported by one different record or page. Cite that record alone and give PDF file page as "PDF p. 5" if confirmed. For PDF matches, always give a single file page as PDF p. N and a supporting paraphrase. Repeat the page on recheck. Never infer a page from the URL. Use PARTIAL for missing qualifiers or mixed support, CONFLICT for contrary evidence, OPEN for insufficient evidence, CUE only for nonfactual questions, fictional props, timecodes or camera directions, never for safety advice. Seek primary evidence for gaps. Test causal links, outcomes, safety steps, dates and exceptions. Never cite a source just because the draft did. Do not echo input links or labels. Keep each explanation below 150 characters. No headings or tables. Return all rows even if uncertain. Each GRAPHIC is a single check. Include ALL displayed numbers in the explanation, check label-value pairs, units, order and the precise meaning of timeline dates. Report newer official updates even when a prior statement was true. Never use CUE for factual graphics. Check each row independently, including repeated claims.'
export type Finding = {
  reused?: boolean
  checkedAt?: number
  local?: boolean
  pageIssue?: string
  route?: 'Production' | 'Interview' | 'Fiction'
  relink?: boolean
  graphic?: boolean
  role?: string
  previous?: { refs?: number[]; text: string; reason: string; status: Finding['status'] }
  id: string
  chapter: number
  text: string
  refs: number[]
  status: 'Match' | 'Partial' | 'Conflict' | 'Open' | 'Cue'
  reason: string
}
export type Frame = {
  fallback?: boolean
  summary: string
  type: 'FLOW' | 'TIME' | 'VS' | 'BAR'
  caption: string
  labels: string[]
  values?: number[]
  refs: number[]
}
const refs = (s: string) => [...new Set([...s.matchAll(/\[W(\d+)\]/g)].map((m) => Number(m[1])))]
const clean = (s: string) =>
  s
    .replace(/\[W\d+\]/g, '')
    .replace(/\*\*|__/g, '')
    .trim()
export type Passage = { start: number; end: number; ids: string[] }
export function claimsFor(s: string, frames: Record<number, Frame> = {}, passages?: Passage[]) {
  let cursor = 0
  const items: Finding[] = []
  const rows = sections(s).rows
  const timed = rows.some((r) => r.time)
  const seg = new Intl.Segmenter(undefined, { granularity: 'sentence' })
  for (const r of rows) {
    if (
      timed
        ? !r.time || (!passages && !spoken.test(r.sub) && !/evidence|fact|证据|依据|事实/i.test(r.sub))
        : /picture|visual|questions|interview|画面|采访/i.test(r.sub)
    )
      continue
    for (const para of r.body.split('\n')) {
      if (
        /^TIMING\s*\|\s*pause=\d+\s*\|\s*guest=\d+\s*\|\s*demo=\d+$/i.test(para.trim()) &&
        /picture|visual|画面|镜头/i.test(r.sub)
      )
        continue
      const ids = refs(para)
      // A short line may also occur in the title or in a previous paragraph.
      let start = para ? s.indexOf(para, cursor) : -1
      while (
        start >= 0 &&
        (s.slice(s.lastIndexOf('\n', start - 1) + 1, start).trim() ||
          s
            .slice(start + para.length)
            .split('\n', 1)[0]
            .trim())
      ) {
        start = s.indexOf(para, start + 1)
      }
      const passage: Passage = { start, end: start + para.length, ids: [] }
      if (start >= 0) cursor = passage.end
      if (start >= 0) passages?.push(passage)
      for (const { segment } of seg.segment(clean(para))) {
        const text = segment.trim()
        if (!/[\p{L}\p{N}]/u.test(text)) continue
        passage.ids.push('Q' + (items.length + 1))
        items.push({
          role: r.sub,
          id: 'Q' + (items.length + 1),
          chapter: r.chapter,
          text,
          refs: ids,
          status: 'Open',
          reason: 'No check returned.',
        })
      }
    }
  }
  for (const [id, f] of Object.entries(frames)) {
    const text =
      f.summary +
      ' ' +
      f.caption +
      ' · ' +
      f.labels.map((l, i) => l + (f.values ? ' ' + f.values[i] : '')).join(' / ')
    items.push({
      id: 'Q' + (items.length + 1),
      graphic: true,
      role: 'Graphic',
      chapter: Number(id),
      text,
      refs: f.refs,
      status: 'Open',
      reason: 'No graphic check returned.',
    })
  }
  return items
}
const withoutTime = (s: string) =>
  s
    .replace(/^[\s*•–—-]+/, '')
    .replace(/\*\*/g, '')
    .replace(/^\s*[\[(]?(?:\d{1,2}:){1,2}\d{2}(?:\s*[–—-]\s*(?:\d{1,2}:){1,2}\d{2})?[\])]?[\s·:—-]*/, '')
    .trim()
// Narrow, complete production-only lines. Mixed or quantitative lines goes to audit.
export function productionCue(q: Finding) {
  if (q.graphic) return false
  if (
    spoken.test(q.role || '') &&
    /^(?:approve or reject\?|would you pay,? or contact the hotel independently\?|do you investigate it yourself,? or contact your bank first\?|back to that unfamiliar Christmas transfer\.|imagine checking your bank account over Christmas and finding a transfer you never made\.|now imagine a notification about adding your payment card to a mobile wallet\.)$/i.test(
      q.text.trim(),
    )
  )
    return true
  if (
    spoken.test(q.role || '') &&
    /^(?:would you (?:approve it or stop|trust them|trust the caller|continue|pause|say yes|proceed|stop|go ahead)|what would you (?:choose|do|do next|ask|say)|which (?:one|would you choose)|do you (?:continue|stop|approve|agree|accept|trust them)|how much of your savings (?:really )?needs to be available for immediate transfer|does all of it need to be available for an immediate online transfer|你会怎么做)[?？]$/i.test(
      q.text.trim(),
    )
  )
    return true
  if (
    /picture|visual|镜头|画面/i.test(q.role || '') &&
    /^(?:(?:PROP|CUE)\s*\|\s*)?(?:(?:demonstration|interview|pause|guest answer)\s*[–—:-]\s*\d{1,2}\s*(?:seconds?|s)|PROP\s*\|\s*(?:fictional (?:S?\$\d+ )?(?:purchase|order|receipt)|purchase|wallet registration|payment requested|independent check|unexpected contact|personal details known|transaction alerts|overseas card use|transfer limits|savings lock))\.?$/i.test(
      q.text.trim(),
    )
  )
    return true
  // Paragraph references can belong to adjacent sentences. Only bypass a reference
  // on a tightly bounded, time-coded stage direction.
  const source = q.text.replace(/^\s*[-*•]*\s*(?:CUE|PROP|ASK)\s*\|\s*/i, '')
  const staging = withoutTime(source)
    .replace(/[.!。]$/, '')
    .trim()
  if (/picture|visual|镜头|画面/i.test(q.role || '') && /^\s*[-*•\s]*\d{1,2}:\d{2}/.test(source)) {
    if (
      /^(?:silent (?:(?:voting|decision|reaction|opening|closing) )?(?:hold|pause)|hold silently|(?:hold|freeze) (?:the )?frame)(?: on (?:the |an? )?(?:(?:static|unfinished|blank|mock|fictional|original|illustrated|final|split|close-up) ){0,2}(?:phone|frame|viewer|decision|choice|calendar|device|illustration|screen|distinction|card|question|audience|host|expert))?$/i.test(
        staging,
      )
    )
      return true
    if (
      /^(?:invite (?:the )?(?:viewers|audience) to (?:vote|choose|decide)(?: between (?:approving and rejecting|yes and no|two options))?|(?:静止|定格|暂停)(?:画面)?)$/i.test(
        staging,
      )
    )
      return true
    if (
      /^(?:\w+-second )?(?:guest|specialist|expert) interview(?:, \d{1,2} seconds?: record (?:the )?(?:(?:guest|specialist|expert)[’']s )?(?:genuine |actual )?(?:answer|explanation|response))?$/i.test(
        staging,
      )
    )
      return true
  }
  if (q.refs.length) return false
  if (
    /^\s*[-*•]*\s*ASK\s*\|\s*(?:how would you explain|what would you look for|what evidence would you need)[^0-9.!?]*\?\s*$/i.test(
      q.text,
    ) &&
    !/\b(?:why|bank|lost|stolen|confirmed|breach|attack|when|reported|should|must|caused|was|were|has|have|is|are|did|does|after|because|according)\b/i.test(
      q.text,
    ) &&
    /picture|visual|采访/i.test(q.role || '')
  )
    return true
  const t = withoutTime(q.text.replace(/^\s*[-*•]*\s*(?:CUE|PROP|ASK)\s*\|\s*/i, ''))
    .replace(/[.!。]$/, '')
    .trim()
  if (
    /picture|visual|镜头|画面/i.test(q.role || '') &&
    /^\s*[-*•]*\s*(?:CUE|PROP|ASK)\s*\|/i.test(q.text) &&
    /^(?:cut|fade|zoom|pan|hold|pause|silent|show|stage|film|illustrate|freeze|record|replay|animate|display|return to|split screen|reveal|mock|fictional|inert|blank|draw|invite|wait|拍摄|定格|展示|画面|镜头|暂停|虚构)\b/i.test(
      t,
    ) &&
    !/[\d%$£€]|https?:|\b(?:never|must|should|always|do not|reported|stolen|lost|gained|confirmed|caused|causes|reimbursed|won|recommend|advises?|claims?|scam|breach|fraud|money|attack|loss|otp|bank|protect|pay|payment|call|contact|click|verify|password|send|disable|enable|reject|approve|block|security|according|is|are|was|were|will|can|could|would|has|have)\b/i.test(
      t,
    )
  )
    return true
  if (
    /picture|visual|镜头|画面/i.test(q.role || '') &&
    !/\d|[%$£€]|https?:|\b(?:always|never|must|should|reported|confirmed|unauthorised|stolen|reimbursed|breach|lost|fraud|scam|protect|transfer|call|contact|click|verify|password|otp|send|disable|enable|reject|approve|block|security|advice|according|said|says|warns|losses|because|is|are|was|were|has|have|will|can|could|would)\b/i.test(
      t,
    )
  ) {
    if (
      /^(?:silent (?:(?:voting|decision|closing) )?(?:hold|pause)|hold silently|freeze(?: the)? frame|pause for (?:a |the )?(?:choice|reveal|vote|reaction)|let (?:the )?(?:viewer|audience)s? (?:choose|decide|vote)|invite (?:the )?(?:viewers|audience) to (?:choose|decide|vote)|cut (?:back )?to (?:the )?(?:presenter|host|expert)|fade to black|record (?:the )?(?:specialist|expert)(?:’s|'s) (?:actual |genuine )?(?:answer|response|explanation))\b[^;]*$/i.test(
        t,
      )
    )
      return true
    if (
      /^(?:original illustration|fictional (?:prop|illustration)|(?:show|film|draw|animate|introduce|use|display|cut to) (?:two |a |an |the )?(?:illustrated|fictional|inert|blank|mock|dummy|abstract|non-interactive))\b/i.test(
        t,
      ) &&
      t.length < 135
    )
      return true
  }
  return (
    /^(?:hold (?:on )?(?:the )?(?:frame|shot|reaction)|(?:cut|fade) to (?:black|wide|close-up|presenter|host|expert)|pause(?: for (?:effect|a beat|the reveal))?|freeze (?:the )?frame|拍摄特写|画面定格|切回主持人|停顿)$/i.test(
      t,
    ) ||
    (/picture|visual|画面|镜头/i.test(q.role || '') &&
      /^(?:(?:show|use|film|draw|animate|cut to) (?:a |an |the )?)?(?:(?:inert|fictional|dummy|mock|illustrative|blank|non-interactive) )+(?:phone|receipt|invoice|business|shop|message|screen|logo|card|prop|checkout|storefront)(?: mock-?up| prop| screen)?$/i.test(
        t,
      ))
  )
}
export function pdfPage(s: string) {
  const cleaned = s.replace(/\[W\d+\](?:\([^)]+\))?/g, '')
  if (/\b(?:pp\.?|pages?)\s*\d+\s*(?:to|[-–—,&])\s*\d+|\bp\.\s*\d+\s*[-–—]\s*\d+/i.test(cleaned)) return
  const pages = [
    ...new Set(
      [...cleaned.matchAll(/\b(?:PDF\s+)?(?:page|p\.?)\s*(\d{1,5})\b|第\s*(\d{1,5})\s*页/gi)].map((m) =>
        Number(m[1] || m[2]),
      ),
    ),
  ]
  return pages.length === 1 && pages[0] > 0 ? pages[0] : undefined
}
function validatePDF(q: Finding, docs: WebLink[], links: WebLink[]) {
  const assigned = q.refs.map((n) => links[n - 1]).filter(Boolean)
  const pdfs = docs.filter(
    (l) => resource(l)?.format === 'PDF' && assigned.some((a) => recordKey(a) === recordKey(l)),
  )
  if (!pdfs.length) {
    if (
      assigned.some((l) => resource(l)?.format === 'PDF') &&
      docs.some((l) => resource(l)?.format === 'PDF') &&
      q.status === 'Partial'
    )
      q.pageIssue = 'Check the cited PDF edition and page against the assigned document.'
    return
  }
  const page = pdfPage(q.reason)
  const matches = assigned.filter((l) => pdfs.some((p) => recordKey(p) === recordKey(l)))
  const anchors = matches.map((l) => Number(/^#page=(\d+)$/i.exec(new URL(l.url).hash)?.[1]))
  const evidencePages = pdfs
    .map((l) => Number(/^#page=(\d+)$/i.exec(new URL(l.url).hash)?.[1]))
    .filter(Boolean)
  if (
    page &&
    docs.length === pdfs.length &&
    new Set(pdfs.map(recordKey)).size === 1 &&
    anchors.includes(page) &&
    anchors.every((p) => !p || p === page) &&
    evidencePages.every((p) => p === page)
  )
    return
  q.status = 'Partial'
  q.pageIssue =
    !page || docs.length !== 1
      ? 'Confirm the exact page and supporting PDF.'
      : evidencePages.some((p) => p !== page)
        ? 'The search link and reported PDF page disagree.'
        : 'PDF page ' + page + ' needs an exact link.'
  q.relink = !!page && docs.length === 1 && evidencePages.every((p) => p === page)
}
export function assess(items: Finding[], s: string, links: WebLink[]) {
  const byId = new Map(items.map((c) => [c.id, c]))
  const seen = new Set<string>()
  for (const ln of s.split('\n')) {
    const m =
      /^[\s*\-•\x60]*Q(\d+)[\s*]*\|\s*\**(MATCH|RELINK|PARTIAL|CONFLICT|OPEN|CUE)\**\s*\|\s*(.+)$/i.exec(
        ln,
      )
    if (!m) continue
    const item = byId.get('Q' + m[1])
    if (!item) continue
    if (seen.has(item.id)) {
      item.status = 'Open'
      item.reason = 'Duplicate review rows. Check the original.'
      continue
    }
    seen.add(item.id)
    delete item.relink
    delete item.pageIssue
    item.reason = m[3].trim()
    const status = m[2].toUpperCase()
    const docs = refs(item.reason)
      .map((i) => links[i - 1])
      .filter((l) => l && ['PDF', 'Document', 'Web'].includes(resource(l)?.format || ''))
    if (
      status === 'CUE' &&
      !/\d/.test(withoutTime(item.text)) &&
      !item.graphic &&
      !/\b(?:always|never|must|should|report|contact|reject|approve|disable|enable|transfer|password|pin|otp|advice|confirmed|according|authorities|bank|wallet)\b/i.test(
        item.text,
      )
    ) {
      item.status = 'Cue'
      continue
    }
    if (status === 'RELINK' && docs.length === 1 && clean(item.reason).length >= 7) {
      item.status = 'Partial'
      item.relink = true
      continue
    }
    if (status === 'PARTIAL' && docs.length) {
      item.status = 'Partial'
      validatePDF(item, docs, links)
      delete item.relink
      continue
    }
    if (status === 'CONFLICT') {
      item.status = 'Conflict'
      continue
    }
    if (status === 'OPEN' || !docs.length || clean(item.reason).length < 9) continue
    const overlap = docs.some((l) =>
      item.refs.some((i) => links[i - 1] && recordKey(links[i - 1]) === recordKey(l)),
    )
    item.status = status === 'MATCH' && overlap ? 'Match' : 'Partial'
    if (status === 'MATCH' && !overlap && docs.length === 1) item.relink = true
    validatePDF(item, docs, links)
    if (!overlap) item.reason = 'Check citation alignment. ' + item.reason
  }
  return items
}
export function extractFrames(text: string) {
  const frames: Record<number, Frame> = {}
  const line = /^\s*[*\x60]*FRAME\s*\|(.+)$/i
  for (const r of sections(text).rows) {
    if (!r.time) continue
    for (const l of r.body.split('\n')) {
      const raw = line.exec(l)?.[1]
      if (!raw) continue
      const [summary, type, caption, ...parts] = clean(raw)
        .split('|')
        .map((p) => p.trim())
      const labels = parts.filter(Boolean)
      if (
        !summary ||
        summary.length > 145 ||
        !caption ||
        caption.length > 50 ||
        !['VS', 'TIME', 'FLOW', 'BAR'].includes(type) ||
        labels.length < 2 ||
        labels.length > 3 ||
        labels.some((l) => l.length > 40) ||
        !refs(raw).length
      )
        continue
      const frame: Frame = { summary, type: type as Frame['type'], caption, labels, refs: refs(raw) }
      if (type === 'BAR') {
        const bars = labels.map((l) => /^([^=]+)=\s*(\d{1,10}(?:\.\d{1,4})?)$/.exec(l))
        if (bars.some((b) => !b)) continue
        frame.labels = bars.map((b) => b![1].trim())
        frame.values = bars.map((b) => Number(b![2]))
        if (!Math.max(...frame.values)) continue
      }
      frames[r.chapter] = frame
    }
  }
  return {
    frames,
    answer: text
      .split('\n')
      .filter((l) => !line.test(l))
      .join('\n'),
  }
}
export function checkedFrame(f: Frame | undefined, claims: Finding[]) {
  if (!f) return
  const graphic = claims.find((c) => c.graphic)
  if (graphic && graphic.status !== 'Match') return
  if (f.type !== 'BAR' && !graphic) return f
  const numbers = (s: string) =>
    (
      clean(s)
        .replace(/(\d)[,\u202f](?=\d{3}\b)/g, '$1')
        .match(/\d+(?:\.\d+)?/g) || []
    ).map(Number)
  if (graphic) {
    const proof = numbers(graphic.reason)
    if (!numbers(graphic.text).every((v) => proof.includes(v))) return
    return f
  }
  if (
    f.refs.some((id) =>
      f.values?.every((v) =>
        claims.some(
          (c) =>
            c.status === 'Match' &&
            c.refs.includes(id) &&
            numbers(c.text).includes(v) &&
            numbers(c.reason).includes(v),
        ),
      ),
    )
  )
    return f
  return undefined
}
