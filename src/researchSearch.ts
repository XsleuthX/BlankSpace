import { findings, type Finding } from './evidence'
import { checkUpdates } from './researchBrief'
import { requestResearch } from './ai'
import { resource, coverage } from './researchSources'
import type { ResearchAnswer, ResearchInput } from './personal.mjs'
export const formats = ['PDF', 'Image', 'YouTube'] as const
export type Target = (typeof formats)[number]
export const goals = {
  PDF: 'Search filetype:pdf for directly relevant original reports, studies or technical papers. Cite the direct publisher PDF, not a portal or search page. Identify the issuer, date and relevant page if available.',
  Image:
    'Search site:commons.wikimedia.org/wiki/File: for directly relevant photographic evidence. Cite the actual Commons File: page for a JPG or PNG, not a gallery, map category or article. Identify the creator if available. Do not claim rights clearance.',
  YouTube:
    'Search site:youtube.com/watch for relevant individual videos from credible sources. Cite the direct watch page, not a playlist, search or channel. Identify the uploader and publication date when known. Never imply you watched the video.',
}
export const retrySearch = (error: unknown) =>
  error instanceof Error &&
  /^DeepSeek (skipped web search|search returned no usable results|citations did not match)/.test(
    error.message,
  )
export const retryDirection =
  'Use hosted web search for this assignment now. Start with three relevant original publishers. Give concise findings, each with a native citation or exact Markdown link from your search results. No invented links.'
export async function gather(
  input: ResearchInput,
  targets: Target[],
  signal: AbortSignal,
  progress: (s: string) => void,
  ask = requestResearch,
  verify = false,
  deepSeek = false,
) {
  signal.throwIfAborted()
  progress('Researching the brief…')
  const extra = input.research.web && input.research.board ? formats.filter((k) => targets.includes(k)) : []
  const goal = extra.length
    ? '\nSeek direct citations for these formats when relevant: ' + extra.join(', ') + '.'
    : ''
  const issues: string[] = []
  let checks: Finding[] | undefined
  let first: ResearchAnswer
  try {
    first = await ask(
      goal && input.prompt.length + goal.length <= 4000 ? { ...input, prompt: input.prompt + goal } : input,
      signal,
    )
  } catch (error) {
    signal.throwIfAborted()
    if (!deepSeek || !input.research.web || !input.research.board || !retrySearch(error)) throw error
    progress('Retrying DeepSeek search for matching sources…')
    const retry = retryDirection + '\n' + input.prompt
    if (retry.length > 4000 && input.context.length + input.prompt.length + 15 > 60000) throw error
    first = await ask(
      retry.length <= 4000
        ? { ...input, prompt: retry }
        : {
            ...input,
            prompt: retryDirection + ' Follow the assignment in context.',
            context: 'Assignment\n' + input.prompt + '\n' + input.context,
          },
      signal,
    )
    issues.push('DeepSeek needed a second search for cited evidence.')
  }
  signal.throwIfAborted()
  const links = [...first.links]
  let answer = first.answer
  const wanted = new Set(extra)
  const cited = links.filter((_, i) => answer.includes('[W' + (i + 1) + ']'))
  // An optional independent format search may overlap the verification pass.
  // Commit all new citations in stable order only after verification returns.
  const jobs = new Map<Target, Promise<{ data: ResearchAnswer } | { error: unknown }>>()
  const query = (format: Target) =>
    goals[format] +
    ' Use the same subject, dates and geography as the user brief below. Return up to two relevant items, one per line, with an inline web citation and a short explanation of its relevance for each. Write in the language of the brief. Skip uncertain matches. Do not output raw links.\n' +
    input.prompt
  function prefetch(format: Target) {
    if (jobs.has(format) || signal.aborted) return
    const req = {
      prompt: query(format),
      context: '',
      history: [],
      research: { web: true, board: false, visuals: [] },
    }
    jobs.set(
      format,
      Promise.resolve()
        .then(() => {
          signal.throwIfAborted()
          return ask(req, signal)
        })
        .then(
          (data) => ({ data }),
          (error) => ({ error }),
        ),
    )
  }
  let halted = false
  if (verify && input.research.board && input.research.web) {
    progress('Checking newer reports and conflicting evidence…')
    try {
      const checking = checkUpdates(input, first.answer, signal, ask)
      const independent = extra.find((f) => !coverage(cited)[f] && query(f).length <= 4000)
      if (independent && links.length < 64 && answer.length < 23800 && !signal.aborted) {
        progress('Checking evidence and searching for ' + independent + ' in parallel…')
        prefetch(independent)
      }
      const updates = await checking
      signal.throwIfAborted()
      const pending = [...links]
      let citedCheck = false
      const checked = updates.answer
        .replace(/\[W(\d+)\]/g, (_, id) => {
          const item = updates.links[Number(id) - 1]
          if (!item || !resource(item)) throw Error('Missing source')
          let at = pending.findIndex((l) => l.url === item.url)
          if (at < 0) {
            at = pending.length
            pending.push(item)
          }
          citedCheck = true
          return '[W' + (at + 1) + ']'
        })
        .replace(/^#{1,6}\s+/gm, '')
      const section =
        '\n\n## ' +
        (/[一-鿿]/.test(input.prompt) ? '查证与更新' : 'Evidence check · review updates') +
        '\n' +
        checked
      if (citedCheck && pending.length <= 64 && answer.length + section.length <= 23800) {
        checks = findings(checked, pending)
        answer += section
        links.splice(0, links.length, ...pending)
        cited.push(...pending.filter((_, i) => checked.includes('[W' + (i + 1) + ']')))
      } else issues.push('Update check could not be included. Recheck the original sources.')
    } catch (e) {
      signal.throwIfAborted()
      const msg = e instanceof Error ? e.message : ''
      if (
        /connection changed|cancelled|Connect a research provider|Connect OpenAI|Remove the API key/i.test(
          msg,
        )
      )
        throw e
      issues.push('Update check incomplete. Check dates and sources manually.')
      halted = /quota|request limit|key and access/i.test(msg)
    }
  }
  if (!halted && input.research.web && input.research.board)
    for (const format of formats) {
      if (!wanted.has(format) || coverage(cited)[format]) continue
      if (links.length >= 64 || answer.length >= 23800) {
        issues.push('Source limit reached.')
        break
      }
      progress('Looking for ' + format + ' sources…')
      try {
        if (query(format).length > 4000) {
          issues.push('Shorten the brief for extra searches.')
          break
        }
        prefetch(format)
        const result = await jobs.get(format)!
        if ('error' in result) throw result.error
        const res = result.data
        signal.throwIfAborted()
        const seen = new Set(cited.map((l) => resource(l)?.key))
        const items: string[] = []
        for (const [i, link] of res.links.entries()) {
          if (links.length >= 64 || items.length === 2) break
          const hit = resource(link)
          if (
            !hit ||
            hit.format !== format ||
            seen.has(hit.key) ||
            !res.answer.includes('[W' + (i + 1) + ']')
          )
            continue
          const title =
            link.title
              .replace(/[\r\n[\]]/g, ' ')
              .trim()
              .slice(0, 170) || new URL(link.url).hostname
          const line = res.answer.split('\n').find((s) => s.includes('[W' + (i + 1) + ']'))
          const detail = line
            ?.replace(/!?\[([^\]]*)\]\(https?:\/\/[^)]*\)/gi, '$1')
            .replace(/https?:\/\/\S+|\[[WVS]\d+\]/gi, '')
            .replace(/^\s*(?:[-*#]+|\d+[.)])\s*/, '')
            .trim()
          const note =
            '- ' +
            (detail && detail.length <= 350 && !/\[W/.test(detail) ? detail : title) +
            ' [W' +
            (links.length + 1) +
            ']'
          if (answer.length + items.join('\n').length + note.length > 23800) break
          items.push(note)
          links.push(link)
          cited.push(link)
          seen.add(hit.key)
        }
        if (items.length) {
          const zh = /[\u4e00-\u9fff]/.test(input.prompt)
          answer +=
            '\n\n## ' +
            (zh
              ? { PDF: '报告线索', Image: '图片线索', YouTube: 'YouTube 视频线索' }[format]
              : {
                  PDF: 'Reports to check',
                  Image: 'Photo references',
                  YouTube: 'YouTube footage to review',
                }[format]) +
            '\n' +
            items.join('\n')
        } else issues.push('No matching ' + format + ' citation.')
      } catch (e) {
        signal.throwIfAborted()
        const msg = e instanceof Error ? e.message : ''
        if (
          /connection changed|cancelled|Connect a research provider|Connect OpenAI|Remove the API key/i.test(
            msg,
          )
        )
          throw e
        issues.push(format + ' search incomplete.')
        if (/request limit|key and access|quota/i.test(msg)) {
          issues.push('Check API access or quota.')
          break
        }
      }
    }
  return { answer, links, issues, ...(checks ? { checks } : {}) }
}
export function summary(result: Pick<ResearchAnswer, 'links'>) {
  return Object.entries(coverage(result.links))
    .filter(([, n]) => n)
    .map(([kind, n]) => n + ' ' + kind)
    .join(' · ')
}
