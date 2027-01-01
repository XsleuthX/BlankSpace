import { useLayoutEffect, useRef } from 'react'
import {
  StickyNote,
  ListChecks,
  Film,
  Upload,
  Maximize,
  Group,
  Undo2,
  Redo2,
  Pencil,
  Link2,
  Palette,
  Lock,
  Unlock,
  Trash2,
  Copy,
  Plus,
  Sparkles,
  RotateCcw,
  Layers,
  ArrowUpRight,
  Clapperboard,
} from 'lucide-react'
import type { Point, Card } from './model'
import { isFrame } from './groups'

export type MenuState = { x: number; y: number; at: Point; card?: Card; ids: string[] }
export function QuickMenu({
  menu,
  map,
  close,
  run,
}: {
  menu: MenuState
  map: boolean
  close: () => void
  run: (k: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const rect = el.parentElement!.getBoundingClientRect()
    el.style.left = Math.max(5, Math.min(menu.x - rect.left, rect.width - el.offsetWidth - 7)) + 'px'
    el.style.top = Math.max(5, Math.min(menu.y - rect.top, rect.height - el.offsetHeight - 6)) + 'px'
    el.querySelector('button')?.focus({ preventScroll: true })
    const dismiss = (e: Event) => {
      if (!el.contains(e.target as Node)) close()
    }
    window.addEventListener('pointerdown', dismiss, true)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', dismiss, true)
      window.removeEventListener('blur', close)
    }
  }, [menu])
  const c = menu.card,
    many = menu.ids.length > 1
  const row = (name: string, I: typeof Pencil, key = name, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        close()
        run(key)
      }}
    >
      <I size={16} />
      {name}
    </button>
  )
  return (
    <div
      role="menu"
      aria-label="Quick actions"
      className="bs-quick"
      ref={ref}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' || e.key === 'Tab') close()
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const all = Array.from(e.currentTarget.querySelectorAll('button:enabled')) as HTMLButtonElement[]
          all[
            (all.indexOf(document.activeElement as HTMLButtonElement) +
              (e.key === 'ArrowDown' ? 1 : -1) +
              all.length) %
              all.length
          ]?.focus()
        }
      }}
    >
      {c ? (
        <>
          {many ? (
            <small>{menu.ids.length} cards selected</small>
          ) : (
            <>
              {row('Edit', Pencil)}
              {c.kind === 'scene' && row('Add shot', Clapperboard, 'Add shot', !!c.locked)}
              {c.mediaType && row('Open media', ArrowUpRight, 'Play')}
              {row('Connect', Link2)}
              {row('Add child', Plus, 'Add child', !!c.locked)}
            </>
          )}
          {row('Style', Palette, 'Style', !!c.locked && !many)}
          {row('Ask AI', Sparkles)}
          <hr />
          {many && row('Group selection', Group)}
          {!many && isFrame(c) && row('Ungroup', Layers, 'Ungroup', !!c.locked)}
          {row('Duplicate', Copy)}
          {!many && row(c.locked ? 'Unlock' : 'Lock', c.locked ? Unlock : Lock)}
          {map && row('Reset position', RotateCcw)}
          {row('Delete', Trash2, 'Delete', !!c.locked && !many)}
        </>
      ) : (
        <>
          {row('Add note', StickyNote)}
          {row('Add task', ListChecks)}
          {row('New scene', Film)}
          {row('Upload media', Upload)}
          <hr />
          {row('Select all', Layers)}
          {row('Fit to screen', Maximize)}
          {map && row('Reset map layout', RotateCcw)}
          <hr />
          {row('Undo', Undo2)}
          {row('Redo', Redo2)}
          <hr/>{row('New page',Plus)}{row('Manage pages',Layers)}{row('Save design reference',Palette)}{row('Clear page',RotateCcw)}{row('Delete page',Trash2)}
        </>
      )}
    </div>
  )
}
