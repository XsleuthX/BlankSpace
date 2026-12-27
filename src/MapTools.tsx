import { useMemo, useState } from 'react'
import { ChevronDown, Focus, Network, X, Link2 } from 'lucide-react'
import { mapChoice, mapModes, arrangeMap, type MapChoice, type MapMode } from './mapView'
import { type Card, type Board, titleOf } from './model'
import { timelineSummary } from './timeline'
import { nodeSummary } from './nodes'
import { AssetPreview } from './AssetPreview'
import { hasAsset, assetSummary } from './assets'
import { icons, label } from './Cards'
import './map.css'

export function useMapView(b: Board, cards: Card[], isMap: boolean, scoped: boolean) {
  const key = 'bs-map-212/' + b.id
  const [local, set] = useState<{ key: string; choice: MapChoice; focus: string }>()
  const saved = useMemo(() => {
    try {
      return mapChoice(localStorage.getItem(key))
    } catch {
      return mapChoice(null)
    }
  }, [key])
  const current = local?.key === key ? local : undefined
  const choice = current?.choice ?? saved
  const focus = current?.focus && cards.some((n) => n.id === current.focus) ? current.focus : ''
  const layout = useMemo(
    () =>
      isMap
        ? arrangeMap(cards, b.edges, scoped ? { mode: 'all', context: true } : choice, scoped ? '' : focus)
        : undefined,
    [cards, b.edges, choice, scoped, focus, isMap],
  )
  function update(next: MapChoice, focus = '') {
    set({ key, choice: next, focus })
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* Still works in memory. */
    }
  }
  return { layout, choice, focus, update }
}
export function MapTools({
  model,
  picked,
  clear,
}: {
  model: ReturnType<typeof useMapView>
  picked: string[]
  clear: () => void
}) {
  const { layout, choice, focus, update } = model
  if (!layout || !layout.total) return null
  const media = choice.mode !== 'linked' && choice.mode !== 'all'
  const one = picked.length === 1 && layout.cards.some((c) => c.id === picked[0])
  const apply = (opts: MapChoice, id = '') => {
    clear()
    update(opts, id)
  }
  return (
    <div className="mapTools dock" aria-label="Map controls">
      {focus ? (
        <>
          <Focus size={16} />
          <b>{layout.focusTitle}</b>
          <button title="Exit focus" onClick={() => apply(choice)}>
            <X size={16} />
          </button>
        </>
      ) : (
        <>
          <label>
            <Network size={15} />
            <select
              aria-label="Map contents"
              value={choice.mode}
              onChange={(e) => apply({ ...choice, mode: e.target.value as MapMode })}
            >
              {Object.entries(mapModes).map(([value, text]) => (
                <option key={value} value={value}>
                  {value === 'linked' && !layout.hasLinks ? 'All · no links' : text}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          {media && (
            <button
              className={choice.context ? 'active' : ''}
              title="Include directly connected cards"
              aria-pressed={choice.context}
              onClick={() => apply({ ...choice, context: !choice.context })}
            >
              <Link2 size={14} />
              Links
            </button>
          )}
          {one && (
            <button
              title="Focus on this card and its connections"
              aria-label="Focus connections"
              onClick={() => apply(choice, picked[0])}
            >
              <Focus size={16} />
            </button>
          )}
        </>
      )}
      <small title="Visible cards out of the current board">
        {layout.cards.length} / {layout.total}
      </small>
    </div>
  )
}

export function MapFace({ c, open }: { c: Card; open: () => void }) {
  const asset = hasAsset(c),
    Icon = icons[c.kind],
    title = titleOf(c)
  const detail = asset
    ? assetSummary(c)
    : c.kind === 'timeline'
      ? timelineSummary(c)
      : c.body && c.title
        ? c.body
        : nodeSummary(c) || c.translation
  return (
    <div className={'mf ' + (asset ? 'mf-asset' : '')}>
      {asset && (
        <div className="mf-thumb">
          <AssetPreview c={c} variant="map" open={open} />
        </div>
      )}
      <div className="mf-copy">
        <span>
          <Icon size={14} />
          {label(c.kind)}
        </span>
        <strong title={title}>{title}</strong>
        {detail && <small title={detail}>{detail}</small>}
      </div>
    </div>
  )
}
