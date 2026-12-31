// Local layout preference. The user's outline stays in their original words.
export function onePage(s: string) {
  return (
    /\b(?:one|1|single)[\s-]*(?:page|canvas|board|sheet)\b|一页|单页|同一画布/i.test(s) &&
    !/\b(?:not|avoid)\s+(?:a )?(?:single|one)[ -]?page/i.test(s)
  )
}
export function outlineLabels(s: string) {
  const lines = s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (lines.length < 3) return []
  const headings = lines
    .slice(1)
    .filter(
      (x) => x.length < 112 && !/^(?:[-•]|https?:)/.test(x) && (!/[?？]$/.test(x) || /^\* /.test(x)),
    )
    .map((x) =>
      x
        .replace(/^(?:[•*#]+\s*|\d+[.)]\s*)/, '')
        .replace(/\*\*|[:：,，\s]+$/g, '')
        .split(/\s[-—]\s/)[0]
        .trim(),
    )
    .filter(Boolean)
  return headings.length >= 3 && headings.length <= 12 ? headings : []
}
export const genericTitle = (s: string) =>
  /^(?:scene|section|chapter|part|段落|场景)\s*\d+$/i.test(s.trim())
export function descriptiveTitle(title: string, body: string, caption?: string, heading?: string) {
  if (!genericTitle(title)) return title
  const lead = body
    .replace(/\[[WSV]\d+\]|[*#_]/g, '')
    .split(/[\n.!?。！？]/)[0]
    .trim()
  const label = heading || caption || lead || title
  return label.length > 58 ? label.slice(0, 55).trimEnd() + '…' : label
}
