import { requestResearch } from '../src/ai'
import { researchModels, type ResearchInput, type ResearchModel } from '../src/personal.mjs'
import { citedSources, type Exchange } from '../src/conversation'
import { sections } from '../src/researchBoard'
import { resource, coverage } from '../src/researchSources'

export type ResearchChoice = ResearchModel | '' | 'compare'
export type Trial = { model: ResearchModel; seconds: number } & ({ turn: Exchange } | { error: string })
export const candidates = Object.keys(researchModels) as ResearchModel[]

// Descriptive counts only. A URL annotation does not establish support or independence.
export function evidenceCounts(turn: Exchange) {
  const links = turn.links || []
  const cited = links.filter((l, i) => resource(l) && turn.answer.includes('[W' + (i + 1) + ']'))
  const formats = coverage(cited)
  const hosts = new Set(cited.map((l) => new URL(l.url).hostname.replace(/^www\./, '')))
  const rows = sections(turn.answer).rows
  const uncited = rows
    .filter(
      (row) =>
        ![...(row.title + ' ' + row.body).matchAll(/\[W(\d+)\]/g)].some((m) => {
          const l = links[Number(m[1]) - 1]
          return l && resource(l)
        }),
    )
    .map((row) => row.title)
  return {
    topics: rows.length,
    uncited,
    formats,
    hosts: hosts.size,
    urls: Object.values(formats).reduce((a, b) => a + b, 0),
  }
}

export async function compareResearch(
  input: ResearchInput,
  page: string,
  signal: AbortSignal,
  ask = requestResearch,
): Promise<Trial[]> {
  if (!input.research.web || !input.research.board) throw Error('Comparison needs a web research brief.')
  signal.throwIfAborted()
  // Each call gets the identical reviewed material, without the other answer or follow-up lookups.
  const trials = await Promise.all(
    candidates.map(async (model): Promise<Trial> => {
      const start = Date.now()
      const elapsed = () => Math.round((Date.now() - start) / 100) / 10
      try {
        const { answer, links } = await ask(input, signal, model)
        signal.throwIfAborted()
        const turn: Exchange = {
          question: input.prompt,
          model: researchModels[model],
          page,
          date: new Date().toISOString().slice(0, 10),
          answer,
          links,
          sources: [
            ...citedSources(answer, input.context),
            ...input.research.visuals.map((v, i) => '[V' + (i + 1) + '] ' + v.label),
          ],
        }
        return { model, seconds: elapsed(), turn }
      } catch (e) {
        signal.throwIfAborted()
        if (e instanceof Error && /connection changed|cancelled|Remove the API key/i.test(e.message))
          throw e
        return { model, seconds: elapsed(), error: e instanceof Error ? e.message : 'No result.' }
      }
    }),
  )
  signal.throwIfAborted()
  return trials
}
