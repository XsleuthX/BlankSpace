import type { CSSProperties } from 'react'
import { type Card, isAxis } from './model'
import { isFrame } from './groups'

// The colours and font keys are the same on every page, including offline copies.
// Keep palette names out of the data so custom colours and imported projects work alike.
export const schemes = [
  { name: 'Paper', fill: '#ffffff', accent: '#64748b', ink: '#252c3b' },
  { name: 'Butter', fill: '#fff3bb', accent: '#b06b05', ink: '#50370b' },
  { name: 'Coral', fill: '#ffdeda', accent: '#d44850', ink: '#70202f' },
  { name: 'Lilac', fill: '#eae4ff', accent: '#8054d2', ink: '#412573' },
  { name: 'Sky', fill: '#dceefa', accent: '#247bb6', ink: '#123956' },
  { name: 'Mint', fill: '#dcf5ea', accent: '#16856c', ink: '#164c3d' },
  { name: 'Slate', fill: '#333e56', accent: '#94c2ff', ink: '#f3f7ff' },
  { name: 'Ink', fill: '#24232f', accent: '#beaeff', ink: '#ffffff' },
] as const

export const typefaces = {
  sans: { name: 'Inter', stack: "'Inter Variable', Inter, system-ui, sans-serif" },
  serif: { name: 'Serif', stack: "Georgia, 'Times New Roman', 'Songti SC', 'SimSun', serif" },
  mono: { name: 'Mono', stack: "ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace" },
  round: {
    name: 'Rounded',
    stack: "ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif",
  },
  kai: {
    name: 'Kai · 楷体',
    stack: "'Kaiti SC', KaiTi, 'STKaiti', 'BiauKai', 'Songti SC', Georgia, serif",
  },
  song: { name: 'Song · 宋体', stack: "'Songti SC', SimSun, 'STSong', 'PMingLiU', Georgia, serif" },
}
type Typeface = keyof typeof typefaces

// Each optional field denotes a user choice. Omitted fields survive a batch edit.
export type StyleDelta = {
  reset?: boolean
  fill?: string | null
  accent?: string | null
  ink?: string | null
  face?: Typeface | null
  size?: number | null
  bold?: boolean
  italic?: boolean
}

function hex(input: unknown) {
  return typeof input === 'string' && /^#[a-f0-9]{6}$/i.test(input) ? input.toLowerCase() : undefined
}
function faceKey(value: unknown): Typeface | undefined {
  if (typeof value !== 'string') return
  if (Object.hasOwn(typefaces, value)) return value as Typeface
  // Approximate supported legacy stacks without injecting imported text as CSS.
  if (/kai|楷体/i.test(value)) return 'kai'
  if (/song|simsun|宋体/i.test(value)) return 'song'
  if (/mono|courier|consolas/i.test(value)) return 'mono'
  if (/round|trebuchet/i.test(value)) return 'round'
  if (/inter|arial|system-ui|sans|helvetica/i.test(value)) return 'sans'
  if (/georgia|times|serif/i.test(value)) return 'serif'
}

function luminance(value: string) {
  const linear = (offset: number) => {
    const x = Number.parseInt(value.slice(offset, offset + 2), 16) / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }
  return linear(1) * 0.2126 + linear(3) * 0.7152 + linear(5) * 0.0722
}

export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function readableInk(fill: string) {
  if (contrast(fill, '#232431') >= 4.5) return '#232431'
  return contrast(fill, '#ffffff') >= 4.5 ? '#ffffff' : '#000000'
}

export function readStyle(c: Card) {
  const m = c.meta || {}
  const special = isFrame(c) || isAxis(c)
  const fill = hex(special ? m.frameFill : c.color)
  const accent = hex(m.accentColor) || (special ? hex(c.color) : undefined)
  const ink = hex(m.textColor)
  const face = faceKey(m.fontFamily)
  const size =
    typeof m.fontSize === 'number' && Number.isFinite(m.fontSize) && m.fontSize >= 8 && m.fontSize <= 256
      ? m.fontSize
      : undefined
  const weight = m.fontWeight
  const bold =
    weight === 'bold' || (typeof weight === 'string' && /^[6-9]00$/.test(weight))
      ? true
      : weight === 'normal' || (typeof weight === 'string' && /^[1-5]00$/.test(weight))
        ? false
        : undefined
  const italic = m.fontStyle === 'italic' ? true : m.fontStyle === 'normal' ? false : undefined
  return { fill, accent, ink, face, size, bold, italic }
}

export function styledCard(card: Card, delta: StyleDelta): Pick<Card, 'color' | 'meta'> {
  const meta = { ...card.meta }
  const special = isFrame(card) || isAxis(card)
  let color = card.color
  if (delta.reset) {
    color = undefined
    for (const key of [
      'accentColor',
      'frameFill',
      'textColor',
      'fontFamily',
      'fontStyle',
      'fontWeight',
      'fontSize',
    ])
      delete meta[key]
  }
  if (delta.fill !== undefined) {
    if (!special) color = hex(delta.fill)
    else if (hex(delta.fill)) meta.frameFill = hex(delta.fill)
    else delete meta.frameFill
  }
  if (delta.accent !== undefined) {
    if (special) color = hex(delta.accent)
    if (hex(delta.accent)) meta.accentColor = hex(delta.accent)
    else delete meta.accentColor
  }
  if (delta.ink !== undefined) {
    if (hex(delta.ink)) meta.textColor = hex(delta.ink)
    else delete meta.textColor
  }
  if (delta.face !== undefined) {
    if (delta.face && Object.hasOwn(typefaces, delta.face)) meta.fontFamily = delta.face
    else delete meta.fontFamily
  }
  if (delta.size !== undefined) {
    if (delta.size != null && Number.isFinite(delta.size) && delta.size >= 12 && delta.size <= 48)
      meta.fontSize = Math.round(delta.size)
    else delete meta.fontSize
  }
  if (delta.bold !== undefined) meta.fontWeight = delta.bold ? 'bold' : 'normal'
  if (delta.italic !== undefined) meta.fontStyle = delta.italic ? 'italic' : 'normal'
  return { color, meta }
}

export function styleChanges(cards: Card[], delta: StyleDelta) {
  const changes = new Map<string, Partial<Card>>()
  if (Object.keys(delta).length)
    for (const c of cards) if (!c.locked) changes.set(c.id, styledCard(c, delta))
  return changes
}

// Apply typography only to authored text. Player controls, PDF pages and action
// buttons keep their UI fonts, colours and scale.
export function appearanceProps(c: Card) {
  const { fill, accent, ink, face, size, bold, italic } = readStyle(c)
  const text = ink || (fill ? readableInk(fill) : undefined)
  const modes = [
    fill && 'fill',
    text && 'ink',
    accent && 'accent',
    face && 'font',
    size && 'size',
    bold !== undefined && 'weight',
    italic !== undefined && 'slant',
  ]
    .filter(Boolean)
    .join(' ')
  if (!modes) return {}
  const style = {
    '--node-fill': fill,
    '--node-ink': text,
    '--node-accent': accent,
    '--node-label': fill && accent && contrast(fill, accent) >= 4.5 ? accent : text,
    '--node-face': face && typefaces[face].stack,
    '--node-size': size && size + 'px',
    '--node-weight': bold !== undefined ? (bold ? 740 : 430) : undefined,
    '--node-slant': italic !== undefined ? (italic ? 'italic' : 'normal') : undefined,
  } as CSSProperties
  return { style, 'data-card-style': modes }
}
