import { useState } from 'react'
import { GalleryVerticalEnd, Keyboard, Link2, Upload, Film, ArrowRight, Clock3 } from 'lucide-react'
import { icons, label } from './Cards'
import type { Kind } from './model'
import { suggestKind } from './capture'
const categories: [string, [Kind, string][]][] = [
  [
    'Structure',
    [
      ['timeline', 'Place events freely'],
      ['group', 'Move cards together'],
    ],
  ],
  [
    'Research',
    [
      ['source', 'URL and article text'],
      ['reference', 'Citation and page'],
      ['question', 'Answers and status'],
      ['claim', 'Check against evidence'],
    ],
  ],
  [
    'Production',
    [
      ['quote', 'Speaker and translation'],
      ['clip', 'Media in and out'],
      ['scene', 'Storyboard with shots'],
      ['story', 'Script and reading time'],
    ],
  ],
  [
    'Essentials',
    [
      ['note', 'Formatted text'],
      ['task', 'Checklist and deadline'],
    ],
  ],
  [
    'Media',
    [
      ['palette','Pick and extract colors'],['chart','Plot live or sourced data'],['data','Paste rows or import CSV'],
      ['image', 'Upload, search or generate'],
      ['video', 'Play on canvas'],
      ['audio', 'Listen and trim'],
      ['pdf', 'Scroll, zoom and quote'],
    ],
  ],
]
const name = (kind: Kind) => (kind === 'source' ? 'Web link' : label(kind))
export function AddMenu({
  picked,
  create,
  templates,
  help,
  demo,
  studio,
  upload,
}: {
  picked: number
  create: (k: Kind, seed: string) => void
  templates: () => void
  help: () => void
  demo: () => void
  studio: () => void
  upload: () => void
}) {
  const [draft, set] = useState('')
  const guess = suggestKind(draft)
  return (
    <div className="addMenu">
      <div className="captureText">
        <textarea
          rows={2}
          placeholder="Paste text, a URL or a subtitle cue"
          aria-label="Quick capture"
          value={draft}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey && draft.trim()) {
              e.preventDefault()
              create(guess, draft)
            }
          }}
        />
        {draft.trim() ? (
          <button className="primary" onClick={() => create(guess, draft)}>
            Add {name(guess)}
            <ArrowRight size={16} />
          </button>
        ) : (
          <button className="control" onClick={upload}>
            <Upload size={16} /> Upload
          </button>
        )}
      </div>
      {categories.map(([category, items]) => (
        <div className={'section-' + category} key={category}>
          <h4>{category}</h4>
          <div className="nodeGrid">
            {items.map(([k, hint]) => {
              const I = k === 'source' ? Link2 : icons[k]
              return (
                <button
                  type="button"
                  key={k}
                  aria-label={name(k)}
                  title={hint}
                  onClick={() => create(k, draft)}
                >
                  <span className="nodeEmblem">
                    <I size={17} />
                  </span>
                  <span>
                    <b>{name(k)}</b>
                    <small>{k === 'group' && picked ? 'Group ' + picked + ' selected' : hint}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <div className="wrap">
        <button className="control" onClick={studio}>
          <Film /> Newsroom demo
        </button>
        <button className="control" onClick={demo}>
          <Clock3 /> Timeline demo
        </button>
        <button className="control" onClick={templates}>
          <GalleryVerticalEnd /> Templates
        </button>
        <button title="Shortcuts" onClick={help}>
          <Keyboard />
        </button>
      </div>
    </div>
  )
}
