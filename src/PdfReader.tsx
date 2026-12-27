import {
  createContext,
  useContext,
  useLayoutEffect,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
  TextLayer,
} from 'pdfjs-dist'
import { FileText, Maximize2, Minus, Plus, Quote, ArrowUpRight } from 'lucide-react'
import { type Card, titleOf } from './model'
import { pdfSource } from './media'
import { bitmapScale, boundedPage, pageAt, pageOffsets, translateScroll, zoomSteps } from './pdfLayout'
import './pdf.css'

export type JumpRequest = { id: string; page: number; complete: () => void }
export const PDFJump = createContext<JumpRequest | undefined>(undefined)
export type PdfQuote = (id: string, body: string, page: number) => void
const fit = zoomSteps.indexOf(1)
type Loaded = { pdf: PDFDocumentProxy; ratio: number }
type Props = { c: Card; url?: string; open?: () => void; quote?: PdfQuote }
type Position = { pg: number; fraction: number; zoom: number; x: number; start: number }
const bookmarks = new Map<string, Position>()
function remember(key: string, value: Position) {
  bookmarks.delete(key)
  if (bookmarks.size >= 120) bookmarks.delete(bookmarks.keys().next().value!)
  bookmarks.set(key, value)
}
const ratioOf = (page: PDFPageProxy) => {
  const v = page.getViewport({ scale: 1 }),
    r = v.height / v.width
  if (!Number.isFinite(r) || r <= 0 || r > 64) throw Error('Unsupported page size.')
  return r
}
function Sheet({
  pdf,
  n,
  width,
  top,
  measured,
}: {
  pdf: PDFDocumentProxy
  n: number
  width: number
  top: number
  measured: (n: number, r: number) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    const parent = element.current!
    let active = true,
      render: RenderTask | undefined,
      layer: TextLayer | undefined
    fail(false)
    async function draw() {
      const [page, { TextLayer }] = await Promise.all([pdf.getPage(n), import('./pdfEngine')])
      if (!active) return
      const ratio = ratioOf(page)
      measured(n, ratio)
      const zoom = width / page.getViewport({ scale: 1 }).width
      const viewport = page.getViewport({ scale: zoom })
      const density = bitmapScale(width, viewport.height, window.devicePixelRatio || 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(width * density)
      canvas.height = Math.ceil(viewport.height * density)
      render = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] })
      await render.promise
      if (!active) return
      const text = document.createElement('div')
      text.className = 'bs-text'
      text.style.setProperty('--total-scale-factor', String(zoom * page.userUnit))
      text.style.setProperty('--scale-round-x', '1px')
      text.style.setProperty('--scale-round-y', '1px')
      parent.replaceChildren(canvas, text)
      try {
        layer = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport })
        await layer.render()
      } catch {
        /* A scan may have no usable text. Keep the page visible. */
      }
    }
    const timer = window.setTimeout(() => {
      void draw().catch(() => {
        if (active) fail(true)
      })
    }, 38)
    return () => {
      active = false
      clearTimeout(timer)
      render?.cancel()
      layer?.cancel()
    }
  }, [pdf, n, width, measured])
  return (
    <div className="bs-sheet" role="group" aria-label={'PDF page ' + n} data-sheet={n} style={{ top }}>
      <div ref={element} className="bs-page-body" />
      {failed && <span>Can’t render page {n}. Try downloading the original.</span>}
    </div>
  )
}

function Reader({
  src,
  c,
  open,
  quote,
  loaded: { pdf, ratio },
}: Omit<Props, 'url'> & { src: string; loaded: Loaded }) {
  const scroller = useRef<HTMLDivElement>(null)
  const key = JSON.stringify([c.id, c.assetId || src])
  const start = boundedPage(Number(c.meta?.page), pdf.numPages)
  const request = useContext(PDFJump)
  const saved = bookmarks.get(key)
  const first = saved?.start === start ? saved : undefined
  const [zoom, setZoom] = useState(first?.zoom ?? fit)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [top, setTop] = useState(0)
  const [draft, edit] = useState<string>()
  const [picked, pick] = useState<{ body: string; page: number }>()
  const [ratios, measure] = useState(() => new Map([[1, ratio]]))
  const measured = useCallback(
    (n: number, r: number) => measure((old) => (old.get(n) === r ? old : new Map(old).set(n, r))),
    [],
  )
  const width = Math.max(44, Math.floor((size.w - 16) * zoomSteps[zoom]))
  const offsets = useMemo(() => pageOffsets(pdf.numPages, width, ratios), [pdf.numPages, width, ratios])
  const last = useRef<{ offsets: number[]; width: number; start: number } | undefined>(undefined)
  const pg = pageAt(offsets, top + Math.min(25, size.h * 0.2))
  const visible: number[] = []
  if (size.w)
    for (
      let i = Math.max(1, pageAt(offsets, top) - 1);
      i <= Math.min(pdf.numPages, pageAt(offsets, top + size.h) + 1);
      i++
    )
      visible.push(i)
  useLayoutEffect(() => {
    const el = scroller.current!
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    })
    observer.observe(el)
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      if (e.deltaY) setZoom((z) => Math.min(zoomSteps.length - 1, Math.max(0, z - Math.sign(e.deltaY))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  useLayoutEffect(() => {
    const el = scroller.current!,
      prev = last.current
    if (!size.w) return
    if (request?.id === c.id && open) {
      el.scrollTop = offsets[boundedPage(request.page, pdf.numPages) - 1]
      el.scrollLeft = 0
      request.complete()
    } else if (!prev || prev.start !== start) {
      const i = boundedPage(first?.pg || start, pdf.numPages) - 1
      el.scrollTop = offsets[i] + (first?.fraction || 0) * (offsets[i + 1] - offsets[i])
      el.scrollLeft = (first?.x || 0) * width
    } else if (prev.offsets !== offsets) {
      el.scrollTop = translateScroll(prev.offsets, offsets, top)
      el.scrollLeft = ((el.scrollLeft + size.w / 2) * width) / prev.width - size.w / 2
    }
    setTop(el.scrollTop)
    last.current = { offsets, width, start }
  }, [offsets, size.w, start, width, request])
  const record = useCallback(() => {
    const el = scroller.current!
    const y = Math.max(0, el.scrollTop),
      i = pageAt(offsets, y) - 1
    setTop(y)
    remember(key, {
      pg: i + 1,
      fraction: (y - offsets[i]) / (offsets[i + 1] - offsets[i]),
      zoom,
      x: el.scrollLeft / width,
      start,
    })
  }, [offsets, key, zoom, width, start])
  useEffect(() => {
    if (size.w) record()
  }, [record, size.w])
  useEffect(() => {
    if (!quote) return
    const inspect = () => {
      const selection = window.getSelection()
      const node = selection?.anchorNode
      if (
        !selection ||
        selection.isCollapsed ||
        !node ||
        !scroller.current?.contains(node) ||
        !scroller.current.contains(selection.focusNode)
      ) {
        pick(undefined)
        return
      }
      const p = Number(node.parentElement?.closest<HTMLElement>('[data-sheet]')?.dataset.sheet)
      const q = Number(
        selection.focusNode?.parentElement?.closest<HTMLElement>('[data-sheet]')?.dataset.sheet,
      )
      const body = selection.toString().trim()
      pick(body && p ? { body, page: Math.min(p, q || p) } : undefined)
    }
    document.addEventListener('selectionchange', inspect)
    return () => document.removeEventListener('selectionchange', inspect)
  }, [quote])
  function jump() {
    if (draft?.trim() && Number.isFinite(Number(draft)))
      scroller.current!.scrollTop = offsets[boundedPage(Number(draft), pdf.numPages) - 1]
    edit(undefined)
  }
  return (
    <>
      <div className="bs-toolbar pdf-interactive" onDoubleClick={(e) => e.stopPropagation()}>
        <label>
          <input
            aria-label="Go to PDF page"
            inputMode="numeric"
            value={draft ?? pg}
            onChange={(e) => edit(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={jump}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              } else if (e.key === 'Escape') {
                e.stopPropagation()
                edit(undefined)
              }
            }}
          />{' '}
          / {pdf.numPages}
        </label>
        <button aria-label="Zoom out PDF" disabled={!zoom} onClick={() => setZoom((z) => z - 1)}>
          <Minus size={16} />
        </button>
        <button
          className="bs-fit"
          aria-label="Fit PDF to width"
          title="Fit to width"
          onClick={() => setZoom(fit)}
        >
          {Math.round(zoomSteps[zoom] * 100)}%
        </button>
        <button
          aria-label="Zoom in PDF"
          disabled={zoom === zoomSteps.length - 1}
          onClick={() => setZoom((z) => z + 1)}
        >
          <Plus size={16} />
        </button>
        {open && (
          <button aria-label="Expand PDF" title="Expand PDF" onClick={open}>
            <Maximize2 size={15} />
          </button>
        )}
      </div>
      <div
        className="bs-scroll pdf-interactive"
        role="region"
        aria-label={'Read ' + titleOf(c)}
        ref={scroller}
        tabIndex={0}
        onScroll={record}
      >
        <div
          style={{
            height: offsets[pdf.numPages] + 6,
            width: width + 16,
            margin: '0 auto',
            position: 'relative',
          }}
        >
          {visible.map((n) => (
            <div key={n} style={{ '--sheet-h': offsets[n] - offsets[n - 1] - 10 + 'px' } as CSSProperties}>
              <Sheet pdf={pdf} n={n} width={width} top={offsets[n - 1] + 8} measured={measured} />
            </div>
          ))}
        </div>
      </div>
      {quote && picked && (
        <button
          className="bs-extract primary pdf-interactive"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            window.getSelection()?.removeAllRanges()
            quote(c.id, picked.body, picked.page)
          }}
        >
          <Quote size={15} /> Create quote · p. {picked.page}
        </button>
      )}
    </>
  )
}

export function PdfReader({ c, url, open, quote }: Props) {
  const source = pdfSource(url || '')
  const [allowed, allow] = useState('')
  const [loaded, set] = useState<Loaded>()
  const [error, setError] = useState('')
  const permitted = source === 'local' || (source === 'external' && url === allowed)
  useEffect(() => {
    let active = true,
      task: PDFDocumentLoadingTask | undefined
    set(undefined)
    setError('')
    async function load() {
      if (!url || !permitted) return
      const { getDocument } = await import('./pdfEngine')
      if (!active) return
      task = getDocument({ url, withCredentials: false, useWasm: false, useSystemFonts: true })
      const pdf = await task.promise,
        first = await pdf.getPage(1)
      if (active) set({ pdf, ratio: ratioOf(first) })
    }
    void load().catch((err) => {
      if (active)
        setError(
          err?.name === 'PasswordException'
            ? 'Locked PDF. Open an unlocked copy to read it here.'
            : source === 'external'
              ? 'This host may block previews. Attach a downloaded copy.'
              : 'Preview unavailable. Try an unprotected PDF file.',
        )
    })
    return () => {
      active = false
      if (task) void task.destroy().catch(() => {})
    }
  }, [url, permitted, source])
  return (
    <div className="bs-reader">
      {open && (
        <div className="bs-document" title="Drag to move · double-click to edit">
          <FileText size={16} />
          <b>{titleOf(c)}</b>
        </div>
      )}
      {loaded && url ? (
        <Reader src={url} loaded={loaded} c={c} open={open} quote={quote} />
      ) : (
        <div className="bs-message">
          {error ||
            (url === undefined || permitted ? (
              'Opening PDF…'
            ) : source === 'external' ? (
              <button className="control" onClick={() => allow(url)}>
                Load preview
              </button>
            ) : (
              'Attach a PDF or use an HTTPS file link.'
            ))}
          {source === 'external' && (
            <a href={url} target="_blank" rel="noreferrer">
              <ArrowUpRight size={14} /> Open original
            </a>
          )}
          {error && open && (
            <button className="control" onClick={open}>
              Open PDF
            </button>
          )}
        </div>
      )}
    </div>
  )
}
