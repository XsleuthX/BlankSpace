import { web, type Board, type Card } from './model'
export const formats = [
  'Bar',
  'Line',
  'Area',
  'Pie',
  'Donut',
  'Stacked bar',
  'Scatter',
  'Ranking',
  'Big number',
  'Timeline',
  'Sankey',
]
export const startColors = ['#193C51', '#377E83', '#F3BD68', '#DF7863', '#F2E8D9']
export const hex = (v: unknown): v is string => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v)
export const colors = (c?: Card) => c?.body.match(/#[a-f\d]{6}\b/gi)?.slice(0, 12) || []
export const sampleTable = 'Category,Value\nNorth,24\nCentral,42\nEast,31'
export function creativeDefaults(k: string): Partial<Card> {
  if (k === 'palette')
    return {
      w: 390,
      h: 200,
      title: 'Color palette',
      body: startColors.join('\n'),
      meta: { palette: true, roles: ['Primary', 'Secondary', 'Accent', 'Highlight', 'Background'] },
    }
  if (k === 'chart' || k === 'data')
    return {
      w: 430,
      h: 300,
      title: k === 'chart' ? 'Chart' : 'Data table',
      body: sampleTable,
      meta: { example: true },
    }
  return {}
}
export function linked(c: Card, b: Pick<Board, 'cards' | 'edges'>) {
  const keys = new Set(
    b.edges.filter((e) => e.to === c.id || e.from === c.id).map((e) => (e.to === c.id ? e.from : e.to)),
  )
  return b.cards.filter((x) => keys.has(x.id) && x.id !== c.id)
}
export function toCSV(rows: string[][]) {
  return rows
    .map((row) =>
      row.map((s) => (/[",\r\n\t]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s)).join(','),
    )
    .join('\n')
}
export function parseGrid(text: string) {
  if (text.length > 120000) throw Error('Use a smaller table (120 KB or less).')
  const sep = text.split('\n')[0].includes('\t') ? '\t' : ','
  let field = '',
    q = false,
    row: string[] = []
  const rows: string[][] = []
  for (let i = 0; i <= text.length; i++) {
    const x = text[i] ?? '\n'
    if (x === '"' && (q || !field)) {
      if (q && text[i + 1] === '"') {
        field += '"'
        i++
      } else q = !q
    } else if (!q && (x === sep || x === '\n')) {
      row.push(field.replace(/\r$/, ''))
      field = ''
      if (row.length > 12) throw Error('Use up to 12 columns.')
      if (x === '\n') {
        if (row.length > 1 || row[0].trim()) rows.push(row)
        row = []
      }
    } else field += x
  }
  if (
    q ||
    rows.length < 2 ||
    rows[0].length < 2 ||
    rows.length > 201 ||
    rows.some((r) => r.length !== rows[0].length)
  )
    throw Error('Use a header and 1–200 rows with matching columns.')
  return rows
}
export function dataFor(c: Card, inputs: Card[]) {
  const data = inputs.find((x) => x.kind === 'data') || c
  const pal = inputs.find((x) => x.kind === 'palette' || x.meta?.palette)
  const paint = colors(pal)
  return {
    data,
    paint: paint.length ? paint : hex(c.color) ? [c.color, ...startColors.slice(1)] : startColors,
  }
}
export function parsed(rows: string[][], kind: string) {
  const series = kind === 'Stacked bar' ? rows[0].length - 1 : 1
  const items = rows.slice(1).map((row) => {
    const s = kind === 'Sankey' ? 2 : 1
    const values = row.slice(s, s + series).map((n) => (n.trim() ? Number(n) : NaN))
    if (
      !row[0].trim() ||
      values.length !== series ||
      values.some((n) => !Number.isFinite(n)) ||
      (kind === 'Sankey' && !row[1].trim())
    )
      throw Error('Each row needs a label and numeric value. Sankey needs From, To, Value.')
    if (['Pie', 'Donut', 'Sankey'].includes(kind) && values.some((n) => n < 0))
      throw Error('Use non-negative values.')
    if (kind === 'Scatter' && !Number.isFinite(Number(row[0])))
      throw Error('Scatter needs numeric X and Y columns.')
    return { name: row[0], to: row[1], values, value: values[0] }
  })
  if (kind === 'Sankey') {
    const visiting = new Set<string>(),
      done = new Set<string>()
    function visit(n: string) {
      if (visiting.has(n)) throw Error('Remove loops from Sankey flows.')
      if (done.has(n)) return
      visiting.add(n)
      items.filter((x) => x.name === n).forEach((x) => visit(x.to))
      visiting.delete(n)
      done.add(n)
    }
    items.forEach((x) => visit(x.name))
  }
  return items
}
export function rowSources(c: Card) {
  return Array.isArray(c.meta?.rowSources) ? c.meta.rowSources.slice(0, 200).map(web) : []
}
export function researchData(answer: string, links: { url: string }[]) {
  const rows: string[][] = [['Label', 'Value']],
    sources: string[] = []
  for (const line of answer.split('\n')) {
    const m = line.match(/^\s*(?:[-*]\s*)?([^|]{1,85})\s*\|\s*([+-]?[\d,.]+)\s*\|.*?\[W(\d+)\]/i)
    if (!m) {
      if (/\|\s*[-+]?[\d.,]/.test(line))
        throw Error('One or more rows lack a valid number or source. Ask for one cited number per row.')
      continue
    }
    const url = web(links[Number(m[3]) - 1]?.url)
    const n = m[2].replace(/,/g, '')
    if (!url || !Number.isFinite(Number(n)) || !/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(m[2]))
      throw Error('Review source markers and numbers. Nothing was applied.')
    rows.push([m[1].trim(), n])
    sources.push(url)
  }
  if (rows.length < 2 || rows.length > 201)
    throw Error('No usable series. Ask for a short list with one cited number per row.')
  return { body: toCSV(rows), rowSources: sources }
}
export function rgb(h: string) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
}
export function colourHex(values: number[]) {
  return (
    '#' +
    values
      .map((n) =>
        Math.max(0, Math.min(255, Math.round(n)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function hsl(h: string) {
  const [r, g, b] = rgb(h).map((n) => n / 255),
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (min + max) / 2
  const hue = !d ? 0 : max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [
    Math.round((60 * hue + 360) % 360),
    Math.round(d ? (100 * d) / (1 - Math.abs(2 * l - 1)) : 0),
    Math.round(100 * l),
  ]
}
export function fromHSL([h, s, l]: number[]) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  return colourHex(
    [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12
      return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    }),
  )
}
export function quantize(data: Uint8ClampedArray) {
  const bins = new Map<number, number[]>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const k = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5)
    const a = bins.get(k) || [0, 0, 0, 0]
    for (let j = 0; j < 3; j++) a[j] += data[i + j]
    a[3]++
    bins.set(k, a)
  }
  return [...bins.values()]
    .sort((a, b) => b[3] - a[3])
    .slice(0, 6)
    .map((a) => colourHex(a.slice(0, 3).map((n) => n / a[3])))
}

// Copy the chart, leaving the approved scene and its source record unchanged.
export function chartFromFrame(c: Card): Partial<Card> | undefined {
  const f = c.meta?.frameData as Record<string, unknown> | undefined
  if (
    f?.type !== 'BAR' ||
    !Array.isArray(f.values) ||
    !Array.isArray(f.labels) ||
    f.labels.length !== f.values.length ||
    !f.values.length
  )
    return
  const values = f.values
  if (!values.every(Number.isFinite) || !f.labels.every((v) => typeof v === 'string')) return
  const links = [...String(c.meta?.frameSources || '').matchAll(/\[W\d+\]\(([^)]+)\)/g)]
    .map((m) => web(m[1]))
    .filter(Boolean)
  const body = toCSV([['Category', 'Value'], ...f.labels.map((v, i) => [v, String(values[i])])])
  return {
    ...creativeDefaults('chart'),
    title: String(f.caption || c.title),
    body,
    meta: {
      chartType: 'Bar',
      rowSources: links.length === 1 ? values.map(() => links[0]) : [],
      frameLinks: links,
      dirty: [0],
    },
  }
}
