import { useEffect, useState, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Volume2, VolumeX, Volume1, ChevronUp } from 'lucide-react'

export function Volume({
  media,
  muted,
  mute,
}: {
  media: RefObject<HTMLMediaElement | null>
  muted: boolean
  mute: (v: boolean) => void
}) {
  const [value, setValue] = useState(100),
    [locked, hardware] = useState(false)
  const [at, place] = useState<{ x: number; y: number }>()
  const button = useRef<HTMLButtonElement>(null),
    box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!at) return
    const outside = (e: Event) => {
      if (!button.current?.contains(e.target as Node) && !box.current?.contains(e.target as Node))
        place(undefined)
    }
    const close = () => place(undefined)
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    window.addEventListener('scroll', outside, true)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
      window.removeEventListener('scroll', outside, true)
    }
  }, [at])
  function change(percent: number) {
    const player = media.current
    if (!player) return
    try {
      player.volume = percent / 100
    } catch {}
    if (Math.abs(player.volume - percent / 100) > 0.01) {
      hardware(true)
      return
    }
    setValue(percent)
    mute(percent === 0)
  }
  const off = muted || !value
  const Icon = off ? VolumeX : value < 50 ? Volume1 : Volume2
  return (
    <>
      <div className="pb-sound">
        <button
          type="button"
          aria-label={off ? 'Unmute' : 'Mute'}
          title={off ? 'Unmute' : 'Mute'}
          onClick={() => {
            if (!value) change(75)
            else mute(!muted)
          }}
        >
          <Icon size={19} />
        </button>
        <button
          type="button"
          ref={button}
          title="Volume"
          aria-label="Volume"
          aria-expanded={!!at}
          onClick={() => {
            const r = button.current!.getBoundingClientRect()
            place(
              at
                ? undefined
                : {
                    x: Math.max(5, Math.min(window.innerWidth - 75, r.x + r.width / 2 - 35)),
                    y: Math.max(6, Math.min(window.innerHeight - 200, r.top - 198)),
                  },
            )
          }}
        >
          <ChevronUp size={14} />
        </button>
      </div>
      {at &&
        createPortal(
          <div
            className="bs-volume"
            role="group"
            aria-label="Volume controls"
            ref={box}
            style={{ left: at.x, top: at.y }}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') {
                e.preventDefault()
                place(undefined)
                button.current?.focus()
              }
            }}
          >
            {locked ? (
              <small>Use device volume</small>
            ) : (
              <>
                <output>{off ? 0 : value}%</output>
                <input
                  autoFocus
                  type="range"
                  min="0"
                  max="100"
                  value={off ? 0 : value}
                  aria-label="Playback volume"
                  aria-orientation="vertical"
                  onChange={(e) => change(e.currentTarget.valueAsNumber)}
                />
              </>
            )}
            <button
              type="button"
              title={off ? 'Unmute' : 'Mute'}
              aria-label={off ? 'Unmute' : 'Mute'}
              onClick={() => {
                if (!value) change(75)
                else mute(!muted)
              }}
            >
              <Icon size={19} />
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
