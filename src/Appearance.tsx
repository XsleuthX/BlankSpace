import { useLayoutEffect, useRef, useState } from 'react'
import { Bold, Check, Italic, RotateCcw, TriangleAlert } from 'lucide-react'
import { type Card, titleOf } from './model'
import {
  appearanceProps,
  contrast,
  readStyle,
  readableInk,
  schemes,
  styleChanges,
  styledCard,
  typefaces,
  type StyleDelta,
} from './cardStyle'
import './appearance.css'
import { Markdown } from './Notes'

type Props = {
  cards: Card[]
  close: () => void
  apply: (changes: Map<string, Partial<Card>>) => void
}

function Colour({ name, value, set }: { name: string; value: string; set: (colour: string) => void }) {
  const [input, type] = useState<string>()
  const invalid = input !== undefined && !/^#?[\da-f]{6}$/i.test(input)
  return (
    <div className="ap-colour">
      <span>{name}</span>
      <div>
        <input
          type="color"
          aria-label={name + ' colour'}
          value={value}
          onChange={(e) => {
            type(undefined)
            set(e.currentTarget.value)
          }}
        />
        <input
          type="text"
          spellCheck={false}
          maxLength={7}
          aria-label={name + ' hex'}
          aria-invalid={invalid}
          autoComplete="off"
          value={input ?? value.toUpperCase()}
          onChange={(e) => {
            const str = e.currentTarget.value
            type(str)
            if (/^#?[\da-f]{6}$/i.test(str)) set('#' + str.replace('#', '').toLowerCase())
          }}
          onBlur={() => type(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
        />
      </div>
    </div>
  )
}

export function Appearance({ cards, close, apply }: Props) {
  const [delta, set] = useState<StyleDelta>({})
  const [night, setNight] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    setNight(!!root.current?.closest('.night'))
  }, [])
  const available = cards.filter((c) => !c.locked)
  const first = available[0]
  if (!first) return <p>Unlock a card to change its style.</p>
  const preview = { ...first, ...styledCard(first, delta) }
  const s = readStyle(preview)
  const fill = s.fill ?? (night ? '#242630' : '#ffffff')
  const ink = s.ink || readableInk(fill)
  const accent = s.accent || (night ? '#b3a2ff' : '#6742e2')
  const unreadable = contrast(ink, fill) < 4.5
  const write = (updates: StyleDelta) => set((prev) => ({ ...prev, ...updates }))
  const count = available.length
  const skipped = cards.length - count
  const sample = preview.title.trim() && preview.body.trim() ? preview.body.trim().split('\n')[0] : ''
  const current = schemes.find((x) => x.fill === fill && x.accent === accent && x.ink === ink)
  const sizes = [12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48]
  return (
    <div className="paintPanel" ref={root}>
      {cards.length > 1 && (
        <small>
          Previewing one of {count} editable cards. Only changed settings apply to the selection.
          {skipped > 0 && ' Skipping ' + skipped + ' locked.'}
        </small>
      )}
      <div className="paintSample" aria-label="Style preview" {...appearanceProps(preview)}>
        <b dir="auto">{titleOf(preview)}</b>
        {sample && first.kind === 'note' ? (
          <Markdown value={sample} />
        ) : (
          <span dir="auto">{sample || 'Aa Bb Cc · 123'}</span>
        )}
      </div>
      <div className="paintLabel">
        Colour scheme <span>{current?.name ?? (s.fill || s.ink || s.accent ? 'Custom' : 'Default')}</span>
      </div>
      <div className="paintSchemes">
        {schemes.map(({ name, fill, ink, accent }) => (
          <button
            key={name}
            title={name}
            aria-label={name + ' scheme'}
            type="button"
            aria-pressed={name === current?.name}
            style={{ backgroundColor: fill, color: ink, borderBottomColor: accent }}
            onClick={() => write({ fill, ink, accent })}
          >
            {name === current?.name ? <Check size={18} strokeWidth={2.5} /> : 'Aa'}
          </button>
        ))}
      </div>
      <div className="paintColours">
        <Colour name="Fill" value={fill} set={(fill) => write({ fill })} />
        <Colour name="Accent" value={accent} set={(accent) => write({ accent })} />
        <Colour name="Text" value={ink} set={(ink) => write({ ink })} />
      </div>
      {unreadable && (
        <div className="paintWarning" role="status">
          <TriangleAlert size={16} /> Low text contrast
          <button onClick={() => write({ ink: null })}>Auto text colour</button>
        </div>
      )}
      <div className="paintType">
        <label>
          Font
          <select
            aria-label="Font family"
            value={s.face || ''}
            onChange={(e) => write({ face: (e.target.value || null) as StyleDelta['face'] })}
          >
            <option value="">Default</option>
            {Object.entries(typefaces).map(([k, v]) => (
              <option key={k} value={k} style={{ fontFamily: v.stack }}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Size
          <select
            aria-label="Font size"
            value={s.size ?? ''}
            onChange={(e) => write({ size: Number(e.target.value) || null })}
          >
            <option value="">Auto</option>
            {s.size && !sizes.includes(s.size) && (
              <option value={s.size} disabled>
                {s.size} px
              </option>
            )}
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </label>
        <div className="paintFormat">
          <button
            type="button"
            title="Bold"
            aria-label="Bold"
            aria-pressed={!!s.bold}
            onClick={() => write({ bold: !s.bold })}
          >
            <Bold size={17} />
          </button>
          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            aria-pressed={!!s.italic}
            onClick={() => write({ italic: !s.italic })}
          >
            <Italic size={17} />
          </button>
        </div>
      </div>
      <div className="paintFoot">
        <button type="button" onClick={() => set({ reset: true })} title="Reset all style settings">
          <RotateCcw size={15} /> Reset
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!Object.keys(delta).length}
          onClick={() => {
            apply(styleChanges(cards, delta))
            close()
          }}
        >
          {count > 1 ? 'Apply to ' + count : 'Apply'}
        </button>
      </div>
    </div>
  )
}
