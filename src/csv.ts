import { titleOf, web, type Card } from './model'
import { nodeSummary } from './nodes'
import { chronological, timelineOf } from './timeline'

function row(...fields: unknown[]) {
  return fields
    .map((v) => {
      const text = String(v ?? '')
      // Protect formula-like imported text and keep quoted multiline cells intact.
      return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
    })
    .join(',')
}

export function exportCSV(cards: Card[], items: Card[]) {
  const titles = new Map(cards.map((c) => [c.id, titleOf(c)]))
  const out = [
    row(
      'ID',
      'Parent',
      'Kind',
      'Title',
      'Content',
      'Translation',
      'Speaker',
      'In (seconds)',
      'Out (seconds)',
      'URL',
      'Tags',
      'Done',
      'Canvas group',
      'Details',
      'Timeline mode',
      'Date or timecode',
      'FPS',
      'Linked cards',
    ),
  ]
  for (const c of items) {
    const group = titles.get(c.groupId || '')
    const t = c.kind === 'timeline' ? timelineOf(c, cards) : undefined
    const fps = t?.mode === 'media' ? t.fps : ''
    out.push(
      row(
        c.id,
        titles.get(c.parentId || ''),
        c.kind,
        c.title,
        c.body,
        c.translation,
        c.speaker,
        c.start,
        c.end,
        c.url,
        c.tags?.join(', '),
        c.done,
        group,
        nodeSummary(c),
        t?.mode,
        '',
        fps,
        '',
      ),
    )
    if (t)
      for (const ev of t.proportional ? chronological(t) : t.events) {
        out.push(
          row(
            c.id + '/' + ev.id,
            titleOf(c),
            'event',
            ev.title,
            ev.detail,
            '',
            '',
            '',
            '',
            web(ev.url),
            '',
            '',
            group,
            '',
            t.mode,
            ev.when,
            fps,
            ev.cardIds.map((id) => titles.get(id) || id).join(' | '),
          ),
        )
      }
  }
  return '\ufeff' + out.join('\r\n')
}
