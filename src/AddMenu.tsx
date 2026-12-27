import { GalleryVerticalEnd, Keyboard, Link2, Paperclip, PanelsTopLeft } from 'lucide-react'
import { icons, label } from './Cards'
import type { Kind } from './model'
type Item = Kind | 'media'
const categories: [string, [Item, string][]][] = [
  [
    'Structure',
    [
      ['timeline', 'Date or timecode events'],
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
      ['scene', 'Organise shots'],
      ['shot', 'Framing and prompt'],
      ['story', 'Script and reading time'],
    ],
  ],
  [
    'Essentials',
    [
      ['note', 'Formatted text'],
      ['task', 'Checklist and deadline'],
      ['media', 'Images, PDF, video or audio'],
    ],
  ],
]
export function AddMenu({
  picked,
  create,
  templates,
  help,
  demo,
}: {
  picked: number
  create: (k: Item) => void
  templates: () => void
  help: () => void
  demo: () => void
}) {
  return (
    <div className="addMenu">
      {categories.map(([category, items]) => (
        <div key={category}>
          <h4>{category}</h4>
          <div className="nodeGrid">
            {items.map(([k, hint]) => {
              const Icon = k === 'media' ? Paperclip : k === 'source' ? Link2 : icons[k]
              return (
                <button key={k} onClick={() => create(k)}>
                  <span className="nodeEmblem">
                    <Icon size={18} />
                  </span>
                  <span>
                    <b>{k === 'source' ? 'Web link' : k === 'media' ? 'Media' : label(k)}</b>
                    <small>{k === 'group' && picked ? 'Group ' + picked + ' selected' : hint}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <div className="wrap">
        <button className="control" onClick={demo}>
          <GalleryVerticalEnd />
          Timeline demo
        </button>
        <button className="control" onClick={templates}>
          <PanelsTopLeft />
          Templates
        </button>
        <button title="Shortcuts" onClick={help}>
          <Keyboard />
        </button>
      </div>
    </div>
  )
}
