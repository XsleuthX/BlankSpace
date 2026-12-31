import { sections } from './researchBoard'
import { spoken } from './editorial'
export type Pace = {
  pause: number
  live: number
  answer: number
  demo: number
  voice: number
  words: number
  over: number
  art: string
}
export function timing(lines: string, p: Pick<Pace, 'voice'>) {
  const s = lines.replace(/\[W\d+\](?:\([^)]+\))?|\[HOLD[^\]]*\]/g, '')
  const han = (s.match(/\p{Script=Han}/gu) || []).length
  const words = (
    s.replace(/\p{Script=Han}/gu, ' ').match(/[\p{L}\p{N}]+(?:[’'.,-][\p{L}\p{N}]+)*/gu) || []
  ).length
  return { words, over: Math.max(0, Math.ceil(words / 2 + han / 4) - p.voice) }
}
export function pace(script: string) {
  const rows = sections(script).rows.filter((r) => r.time)
  const out: Record<number, Pace> = {}
  const counts = new Map<string, number>()
  const themes: [string, RegExp][] = [
    ['Interview', /interview|expert|guest|采访|专家/i],
    ['Wallet', /pay|wallet|transaction|transfer|bank|card|receipt|钱|支付|银行/i],
    ['Message', /message|phone|email|text|chat|notification|手机|短信/i],
    ['Records', /record|evidence|report|case|document|file|data|报告|资料|数据/i],
    ['Decision', /choice|choose|decision|compare|versus|选择|对比/i],
    ['Review', /review|zoom|check|verify|inspect|detail|检查|核实/i],
  ]
  const scheduled =
    /\b(?:INTERVIEW|DEMONSTRATION|GUEST ANSWER)\s*[–—:-]\s*\d{1,2}\s*(?:seconds?|s)\b/i.test(script)
  for (const id of new Set(rows.map((r) => r.chapter))) {
    const group = rows.filter((r) => r.chapter === id)
    const first = group[0],
      duration = Math.max(0, Number(first.end) - Number(first.start))
    const cue = group
      .filter((r) => /picture|visual|画面|镜头/i.test(r.sub))
      .map((r) => r.body)
      .join(' ')
    const lines = group
      .filter((r) => spoken.test(r.sub))
      .map((r) => r.body)
      .join(' ')
    const plan = first.title + ' ' + cue
    const explicit = cue.match(/TIMING\s*\|\s*pause=(\d+)\s*\|\s*guest=(\d+)\s*\|\s*demo=(\d+)\b/i)
    const seconds = (tag: string, otherwise: number) => {
      const hits = [
        ...cue.matchAll(
          new RegExp('(?:' + tag + ')\\s*[–—:-]\\s*(\\d{1,3})\\s*(?:seconds?|s)\\b', 'gi'),
        ),
      ]
      return hits.length ? hits.reduce((sum, m) => sum + Number(m[1]), 0) : otherwise
    }
    const pause = explicit
      ? Number(explicit[1])
      : seconds('pause', Math.min(3, Math.floor(duration / 5)))
    const answer = explicit
      ? Number(explicit[2])
      : seconds(
          'interview|guest answer',
          !scheduled && /interview|expert|sound ?bite|vox pop|guest|采访|专家/i.test(plan)
            ? Math.min(12, Math.floor(duration * 0.4))
            : 0,
        )
    const demo = explicit
      ? Number(explicit[3])
      : seconds(
          'demonstration|demo',
          !scheduled && /demo(?:nstrat\w*)?\b|walk-?through|show.and.tell|reenact|演示|示范/i.test(plan)
            ? Math.min(10, Math.floor(duration * 0.33))
            : 0,
        )
    const live = answer + demo,
      voice = duration - pause - live
    const art = themes
      .map(([name, re]) => ({
        name,
        score: (re.test(plan) ? 5 : re.test(lines) ? 1 : 0) - (counts.get(name) || 0) * 4,
      }))
      .sort((a, b) => b.score - a.score)[0].name
    counts.set(art, (counts.get(art) || 0) + 1)
    out[id] = { pause, answer, demo, live, voice, art, ...timing(lines, { voice }) }
  }
  return out
}
