// Use a page estimate until a page first enters the viewport. Keep scroll coordinates independent of canvas zoom.
export const zoomSteps = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4]
export const boundedPage = (n: number, count: number) =>
  Math.max(1, Math.min(count, Number.isFinite(n) ? Math.round(n) : 1))
export function pageOffsets(count: number, width: number, ratios: Map<number, number>) {
  const offsets = [0],
    fallback = ratios.get(1) || 1.41
  for (let page = 1; page <= count; page++)
    offsets.push(offsets[page - 1] + Math.ceil(width * (ratios.get(page) ?? fallback)) + 10)
  return offsets
}
export function pageAt(offsets: number[], top: number) {
  let lo = 0,
    hi = offsets.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid] <= top) lo = mid
    else hi = mid
  }
  return lo + 1
}
export function translateScroll(prev: number[], next: number[], top: number) {
  const i = pageAt(prev, top) - 1
  return next[i] + ((top - prev[i]) * (next[i + 1] - next[i])) / (prev[i + 1] - prev[i])
}
export function bitmapScale(w: number, h: number, dpr: number) {
  return Math.min(Math.max(1.6, dpr), 3, 4096 / Math.max(w, h), Math.sqrt(4000000 / (w * h)))
}
