import { X, Plus } from 'lucide-react'
import { titleOf, type Card } from './model'
import { visualCard, type SnapshotChoice } from './visuals'
export function VisualPicker({
  cards,
  chosen,
  items,
  change,
}: {
  cards: Card[]
  chosen: Card[]
  items: SnapshotChoice[]
  change: (items: SnapshotChoice[]) => void
}) {
  const scope = new Set(chosen.map((c) => c.id))
  const sources = cards.filter(visualCard).sort((a, b) => Number(scope.has(b.id)) - Number(scope.has(a.id)))
  function entry(c: Card) {
    return {
      id: c.id,
      at: c.mediaType === 'pdf' ? Math.max(1, Math.floor(Number(c.meta?.page) || 1)) : c.start || 0,
    }
  }
  const update = (i: number, value: SnapshotChoice) => change(items.map((v, n) => (n === i ? value : v)))
  if (!sources.length)
    return (
      <div className="rv-options">
        Attach an image, PDF or video on this page first. External links stay private.
      </div>
    )
  return (
    <div className="rv-options">
      <span>Choose up to three snapshots from this page. These are separate from card text.</span>
      {items.map((v, i) => {
        const card = sources.find((c) => c.id === v.id)
        return (
          <div className="rv-row" key={i}>
            <select
              aria-label={'Visual ' + (i + 1)}
              value={v.id}
              onChange={(e) => update(i, entry(sources.find((c) => c.id === e.target.value)!))}
            >
              {sources.map((c) => (
                <option key={c.id} value={c.id}>
                  {titleOf(c)} · {c.mediaType}
                </option>
              ))}
            </select>
            {card && card.mediaType !== 'image' && (
              <label>
                {card.mediaType === 'pdf' ? 'Page' : 'Seconds'}
                <input
                  type="number"
                  min={card.mediaType === 'pdf' ? 1 : 0}
                  step={card.mediaType === 'pdf' ? 1 : 0.1}
                  value={Number.isFinite(v.at) ? v.at : ''}
                  onChange={(e) => update(i, { ...v, at: e.currentTarget.valueAsNumber })}
                />
              </label>
            )}
            <button title="Remove snapshot" onClick={() => change(items.filter((_, n) => n !== i))}>
              <X size={14} />
            </button>
          </div>
        )
      })}
      {items.length < 3 && (
        <button
          onClick={() =>
            change([...items, entry(sources.find((c) => !items.some((v) => v.id === c.id)) || sources[0])])
          }
        >
          <Plus size={14} />
          Add snapshot
        </button>
      )}
    </div>
  )
}
