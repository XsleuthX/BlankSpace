import { useRef, useState, Fragment, type ReactNode } from 'react'
import {
  Bold,
  Italic,
  Heading2,
  Highlighter,
  List,
  ListOrdered,
  TextQuote,
  Link2,
  Eye,
  PenLine,
} from 'lucide-react'
import { web, type Card } from './model'
import { Parser } from 'htmlparser2'
function rich(text: string) {
  const bits: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(
    /\*\*([^*\n]+)\*\*|==([^=\n]+)==|\*([^*\n]+)\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
  )) {
    bits.push(text.slice(last, m.index))
    last = m.index! + m[0].length
    bits.push(
      <Fragment key={last}>
        {m[1] ? (
          <strong>{m[1]}</strong>
        ) : m[2] ? (
          <mark>{m[2]}</mark>
        ) : m[3] ? (
          <em>{m[3]}</em>
        ) : web(m[5]) ? (
          <a target="_blank" rel="noreferrer" onPointerDown={(e) => e.stopPropagation()} href={web(m[5])}>
            {m[4]}
          </a>
        ) : (
          m[0]
        )}
      </Fragment>,
    )
  }
  return (
    <>
      {bits}
      {text.slice(last)}
    </>
  )
}
export function Markdown({ value }: { value: string }) {
  return (
    <div className="mdNote">
      {value.split('\n').map((l, i) => {
        const part = /^(#{1,3}|>|[-*]|\d+\.)\s+(.*)$/.exec(l)
        const k = part?.[1] || '',
          line = rich(part?.[2] || l)
        return (
          <div
            key={i}
            className={k.startsWith('#') ? 'mdHeading' : k === '>' ? 'mdQuote' : k ? 'mdRow' : ''}
          >
            {k && !k.startsWith('#') && k !== '>' && <b>{k.endsWith('.') ? k : '•'}</b>}
            {l ? line : <br />}
          </div>
        )
      })}
    </div>
  )
}
type Fields = { c: Card; change: (patch: Partial<Card>, field?: string) => void }
export function NoteEditor({ c, change }: Fields) {
  const ref = useRef<HTMLTextAreaElement>(null),
    [read, preview] = useState(false)
  const body = c.body
  function wrap(left: string, right = '') {
    const el = ref.current
    if (!el) return
    const a = el.selectionStart,
      b = el.selectionEnd
    const prefix = !right && a > 0 && body[a - 1] !== '\n' ? '\n' + left : left
    const selected = body.slice(a, b) || 'Text'
    change({ body: body.slice(0, a) + prefix + selected + right + body.slice(b) }, 'body')
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + prefix.length, a + prefix.length + selected.length)
    })
  }
  return (
    <div className="noteEditor">
      <div className="noteToolbar">
        {(
          [
            ['Bold', Bold, '**', '**'],
            ['Italic', Italic, '*', '*'],
            ['Heading', Heading2, '## ', ''],
            ['Highlight', Highlighter, '==', '=='],
            ['List', List, '- ', ''],
            ['Numbered list', ListOrdered, '1. ', ''],
            ['Quotation', TextQuote, '> ', ''],
            ['Insert link', Link2, '[', '](https://)'],
          ] as const
        ).map(([label, I, left, right]) => (
          <button
            title={label}
            key={label}
            disabled={read}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => wrap(left, right)}
          >
            <I size={16} />
          </button>
        ))}
        <button
          title={read ? 'Edit note' : 'Preview note'}
          className={read ? 'active' : ''}
          onClick={() => preview(!read)}
        >
          {read ? <PenLine /> : <Eye />}
        </button>
      </div>
      {read ? (
        <Markdown value={body || 'Empty note'} />
      ) : (
        <textarea
          ref={ref}
          aria-label="Note text"
          autoFocus={!c.body && !c.title}
          placeholder="Write a note or paste Markdown…"
          rows={7}
          value={body}
          onChange={(e) => change({ body: e.target.value }, 'body')}
        />
      )}
    </div>
  )
}

// Read an article from an explicitly chosen file. Never mount third-party markup or load remote scripts.
export function ReadSource({ c, change }: Fields) {
  const [message, set] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const current = useRef(c)
  current.current = c
  async function load(file: File) {
    try {
      if (file.size > 5_000_000) throw Error('Choose an article smaller than 5 MB.')
      const text = await file.text()
      if (!host.current || current.current.id !== c.id) return
      if (current.current !== c)
        throw Error('This card changed while reading the article. Choose the article again.')
      let title = '',
        all = '',
        article = '',
        hidden = 0,
        inArticle = 0,
        inTitle = 0,
        date = '',
        canonical = ''
      if (/\.html?$/i.test(file.name)) {
        const skip = new Set([
          'script',
          'style',
          'noscript',
          'template',
          'svg',
          'iframe',
          'footer',
          'nav',
          'aside',
          'form',
          'object',
        ])
        const parser = new Parser({
          onopentag(tag, a) {
            if (skip.has(tag)) hidden++
            if (tag === 'title') inTitle++
            if (tag === 'article') inArticle++
            if (tag === 'link' && a.rel === 'canonical') canonical = web(a.href)
            if (tag === 'meta' && a.property === 'article:published_time')
              date = (a.content || '').slice(0, 10)
            if (['p', 'h1', 'h2', 'br', 'li'].includes(tag)) {
              all += '\n'
              if (inArticle) article += '\n'
            }
          },
          ontext(s) {
            if (hidden) return
            if (inTitle) {
              title += s
              return
            }
            all += s
            if (inArticle) article += s
          },
          onclosetag(tag) {
            if (skip.has(tag)) hidden--
            if (tag === 'title') inTitle--
            if (tag === 'article') inArticle--
          },
        })
        parser.end(text)
      } else all = text
      const body = (article.trim() || all)
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join('\n')
      if (!body) throw Error('No article text found.')
      change({
        body: [c.body, body].filter(Boolean).join('\n\n'),
        title: c.title || title.trim() || file.name,
        url: c.url || canonical || undefined,
        meta: { ...c.meta, ...(date ? { publishedOn: date } : {}) },
      })
      set('Added ' + body.length.toLocaleString() + ' characters')
    } catch (e) {
      set((e as Error).message)
    }
  }
  const input = useRef<HTMLInputElement>(null)
  return (
    <div ref={host}>
      <input
        hidden
        type="file"
        ref={input}
        accept=".html,.htm,.txt,.md"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void load(file)
          e.target.value = ''
        }}
      />
      <button className="control" onClick={() => input.current?.click()}>
        Extract text from saved article
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  )
}
