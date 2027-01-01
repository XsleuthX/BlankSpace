import { useRef, useState, useEffect } from 'react'
import { Film, Plus, ArrowLeft, ArrowRight, GripVertical, ImagePlus, Play } from 'lucide-react'
import { type Card, titleOf, web } from './model'
import { positive, text } from './nodes'
import { Photo } from './Cards'
import './storyboard.css'

type Props = {
  scene: Card
  shots: Card[]
  action: (k: string, id: string) => void
  reorder: (id: string, to: string) => void
  locks: Map<string, Card>
  open: (id: string) => void
  active?: string
}
export function Storyboard({ scene, shots, action, reorder, open, locks, active }: Props) {
  const total = shots.reduce((n, s) => n + (positive(s, 'duration') || 5), 0)
  const list = useRef<HTMLDivElement>(null)
  const [over, highlight] = useState('')
  const drag = useRef<{ id: string; x: number; y: number } | null>(null)
  const activePosition = shots.findIndex((s) => s.id === active)
  useEffect(() => {
    const root = list.current
    if (!root || !active) return
    const target = Array.from(root.querySelectorAll<HTMLElement>('[data-shot]')).find(
      (el) => el.dataset.shot === active,
    )
    if (target) root.scrollTo({ left: target.offsetLeft - (root.clientWidth - target.clientWidth) / 2 })
  }, [active, activePosition, shots.length])
  const add = () => action('Add shot', scene.id)
  return (
    <div className="sb-scene">
      <header>
        <span>
          <Film size={15} /> SCENE
        </span>
        <span>
          {shots.length} {shots.length === 1 ? 'shot' : 'shots'} · {+total.toFixed(2)}s
        </span>
        <button disabled={scene.locked || locks.has(scene.id)} onClick={add}>
          <Plus size={15} />
          Add shot
        </button>
      </header>
      <strong title={scene.body}>{scene.title || 'Scene'}</strong>
      {!!scene.body && <p>{scene.body}</p>}
      <div
        className="sb-strip"
        ref={list}
        data-no-drag
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {shots.map((shot, i) => {
          const locked = scene.locked || shot.locked || locks.has(shot.id)
          const edit = () => action('Edit shot', shot.id)
          const frame = web(shot.meta?.frameReference)
          const reference =
            /^https:\/\/(?:upload\.wikimedia\.org|commons\.wikimedia\.org|api\.openverse\.org)\//.test(frame)
              ? frame
              : ''
          const asset = !!shot.mediaType && !!(shot.assetId || shot.url)
          return (
            <div
              key={shot.id}
              data-shot={shot.id}
              className={
                'sb-frame' + (over === shot.id ? ' sb-drop' : '') + (active === shot.id ? ' sb-active' : '')
              }
            >
              <div className="sb-row">
                <button
                  className="sb-grab"
                  disabled={locked}
                  title="Drag to reorder"
                  aria-label={'Move shot ' + (i + 1)}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return
                    e.stopPropagation()
                    e.currentTarget.setPointerCapture(e.pointerId)
                    drag.current = { id: shot.id, x: e.clientX, y: e.clientY }
                  }}
                  onPointerMove={(e) => {
                    if (drag.current?.id !== shot.id) return
                    const r = list.current!.getBoundingClientRect()
                    if (e.clientX < r.left + 22) list.current!.scrollLeft -= 14
                    if (e.clientX > r.right - 22) list.current!.scrollLeft += 14
                    highlight(
                      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-shot]')
                        ?.dataset.shot || '',
                    )
                  }}
                  onPointerCancel={() => {
                    drag.current = null
                    highlight('')
                  }}
                  onPointerUp={(e) => {
                    const d = drag.current
                    drag.current = null
                    highlight('')
                    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3) {
                      const dest = document
                        .elementFromPoint(e.clientX, e.clientY)
                        ?.closest<HTMLElement>('[data-shot]')?.dataset.shot
                      if (dest) reorder(shot.id, dest)
                    } else edit()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault()
                      e.stopPropagation()
                      const dest = shots[i + (e.key === 'ArrowLeft' ? -1 : 1)]
                      if (dest) reorder(shot.id, dest.id)
                    }
                  }}
                >
                  <GripVertical size={14} />
                  {String(i + 1).padStart(2, '0')}
                </button>
                <span>{positive(shot, 'duration') || 5}s</span>
                <button
                  title="Move shot left"
                  disabled={locked || !i}
                  onClick={() => reorder(shot.id, shots[i - 1].id)}
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  title="Move shot right"
                  disabled={locked || i === shots.length - 1}
                  onClick={() => reorder(shot.id, shots[i + 1].id)}
                >
                  <ArrowRight size={14} />
                </button>
              </div>
              <button
                className="sb-still"
                title={
                  asset
                    ? 'Open shot media'
                    : reference
                      ? 'Reference only · ' +
                        String(shot.meta?.referenceCredit || 'Check rights') +
                        ' · Click to attach footage'
                      : 'Attach shot media'
                }
                disabled={!asset && locked}
                onClick={() => (asset ? open(shot.id) : action('Attach shot', shot.id))}
              >
                {shot.mediaType === 'image' && asset ? (
                  <Photo c={shot} />
                ) : asset ? (
                  <Play size={23} />
                ) : frame && !reference ? (
                  <span className="frameLink">See linked reference</span>
                ) : reference ? (
                  <>
                    <img src={reference} loading="lazy" alt="Shot reference" referrerPolicy="no-referrer" />
                    <span className="frameBadge">Reference</span>
                  </>
                ) : (
                  <>
                    <ImagePlus size={19} />
                    Add frame
                  </>
                )}
              </button>
              <button className="sb-title" onClick={edit} title="Edit shot">
                <b>{titleOf(shot)}</b>
                <small>
                  {[text(shot, 'shotSize'), text(shot, 'cameraMove')].filter(Boolean).join(' · ') ||
                    shot.body ||
                    'Edit shot'}
                </small>
              </button>
            </div>
          )
        })}
        <button className="sb-new" disabled={scene.locked || locks.has(scene.id)} onClick={add}>
          <Plus size={21} />
          {shots.length ? 'Add shot' : 'Add the first shot'}
        </button>
      </div>
    </div>
  )
}
