import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { AudioLines, FileText, Film, ImageIcon, ImageOff, Maximize2, Play } from 'lucide-react'
import { titleOf, web, type Card } from './model'
import { assetDuration, assetPage, assetSummary, hasAsset } from './assets'
import { frames } from './sample'
import { getBlob } from './projects'
import { pdfFile, pdfSource } from './media'
import { boundedPage } from './pdfLayout'
import './asset-preview.css'

type Props = {
  c: Card
  variant: 'map' | 'row' | 'gallery'
  open: () => void
}

// A fast scroll through a large board should not start a decoder for every card.
const queue = new Set<() => void>()
let running = 0
function schedule(work: () => Promise<void>, signal: AbortSignal) {
  function run() {
    queue.delete(run)
    signal.removeEventListener('abort', skip)
    running++
    void work().finally(() => {
      running--
      queue.values().next().value?.()
    })
  }
  function skip() {
    queue.delete(run)
  }
  if (running < 2) run()
  else {
    queue.add(run)
    signal.addEventListener('abort', skip, { once: true })
  }
}

function videoFrame(url: string, start: number, limit: number, signal: AbortSignal) {
  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    const node = document.createElement('video')
    const timeout = window.setTimeout(fail, 8000)
    function release() {
      clearTimeout(timeout)
      signal.removeEventListener('abort', fail)
      node.onloadeddata = node.onloadedmetadata = node.onseeked = node.onerror = null
      node.removeAttribute('src')
      node.load()
    }
    function fail() {
      release()
      reject(new Error('Frame unavailable'))
    }
    function draw() {
      if (node.seeking || node.readyState < 2) return
      try {
        const w = node.videoWidth,
          h = node.videoHeight
        if (!w || !h) return fail()
        const scale = Math.min(1, limit / Math.max(w, h))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(w * scale))
        canvas.height = Math.max(1, Math.round(h * scale))
        const context = canvas.getContext('2d')
        if (!context) return fail()
        context.drawImage(node, 0, 0, canvas.width, canvas.height)
        release()
        resolve(canvas)
      } catch {
        fail()
      }
    }
    node.muted = true
    node.playsInline = true
    node.preload = 'auto'
    node.onloadedmetadata = () => {
      if (start > 0 && start < node.duration) {
        try {
          node.currentTime = start
        } catch {
          fail()
        }
      }
    }
    node.onloadeddata = node.onseeked = draw
    node.onerror = fail
    signal.addEventListener('abort', fail, { once: true })
    // Only locally acquired object URLs or bundled video data reach this element. Never call play().
    node.src = url
  })
}

async function pdfPage(url: string, requested: number, limit: number, signal: AbortSignal) {
  const { getDocument } = await import('./pdfEngine')
  signal.throwIfAborted()
  const task = getDocument({ url, useWasm: false, useSystemFonts: true, withCredentials: false })
  let render: import('pdfjs-dist').RenderTask | undefined
  const cancel = () => {
    render?.cancel()
    void task.destroy().catch(() => {})
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const pdf = await task.promise
    const number = boundedPage(requested, pdf.numPages)
    const page = await pdf.getPage(number)
    signal.throwIfAborted()
    const natural = page.getViewport({ scale: 1 })
    const scale = limit / Math.max(natural.width, natural.height)
    if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid page size')
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    render = page.render({ canvas, viewport })
    await render.promise
    return { canvas, number }
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) await task.destroy().catch(() => {})
  }
}

// The image is the only remote type that can load before an explicit preview.
function directPicture(c: Card) {
  if (c.mediaType === 'image') {
    if (!c.assetId) return web(c.url)
    return Object.hasOwn(frames, c.assetId) ? frames[c.assetId] : ''
  }
  const poster = c.meta?.posterId
  if (c.mediaType === 'video' && typeof poster === 'string' && Object.hasOwn(frames, poster)) {
    const src = frames[poster]
    if (/^data:image\//i.test(src) || /\.(webp|png|jpe?g)$/i.test(src)) return src
  }
  return ''
}

type Thumb = { url?: string; page?: number; failed?: boolean }
function stop(e: SyntheticEvent) {
  e.stopPropagation()
}

export function AssetPreview({ c, variant, open }: Props) {
  if (!hasAsset(c)) return null
  const key = JSON.stringify([
    c.mediaType,
    c.assetId,
    c.url,
    c.start,
    assetPage(c),
    typeof c.meta?.posterId === 'string' ? c.meta.posterId : null,
    variant,
  ])
  return <Preview key={key} c={c} variant={variant} open={open} />
}

function Preview({ c, variant, open }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [thumb, show] = useState<Thumb>({})
  const { assetId, mediaType, start = 0 } = c
  const direct = directPicture(c)
  const page = assetPage(c)
  const gallery = variant === 'gallery'
  useEffect(() => {
    const target = button.current
    if (!target || !assetId || direct || mediaType === 'audio') return
    const id = assetId
    const controller = new AbortController()
    const { signal } = controller
    let result = ''
    async function prepare() {
      let fileUrl = ''
      try {
        const builtIn = Object.hasOwn(frames, id) ? frames[id] : ''
        if (!builtIn) {
          const raw = await getBlob(id)
          signal.throwIfAborted()
          const file = raw && mediaType === 'pdf' ? await pdfFile(raw) : raw
          signal.throwIfAborted()
          if (!file) throw new Error('File missing')
          fileUrl = URL.createObjectURL(file)
        }
        if (mediaType === 'image') {
          result = fileUrl
          show({ url: result })
          return
        }
        const src = builtIn || fileUrl
        const limit = gallery ? 640 : 200
        if (mediaType === 'pdf' && pdfSource(src) !== 'local') return
        if (mediaType === 'video' && !fileUrl && !/^data:video\//i.test(src)) return
        const { canvas, number } =
          mediaType === 'pdf'
            ? await pdfPage(src, page, limit, signal)
            : { canvas: await videoFrame(src, start, limit, signal), number: undefined }
        signal.throwIfAborted()
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.9))
        canvas.width = canvas.height = 0
        signal.throwIfAborted()
        if (!blob) throw new Error('No thumbnail')
        result = URL.createObjectURL(blob)
        show({ url: result, page: number })
      } catch {
        if (!signal.aborted) show({ failed: true })
      } finally {
        if (fileUrl && fileUrl !== result) URL.revokeObjectURL(fileUrl)
      }
    }
    let observer: IntersectionObserver | undefined
    if (typeof IntersectionObserver === 'undefined') schedule(prepare, signal)
    else {
      let near = false,
        queued = false
      observer = new IntersectionObserver(
        (entries) => {
          near = !!entries.at(-1)?.isIntersecting
          if (signal.aborted || queued || !near) return
          queued = true
          schedule(async () => {
            queued = false
            // Keep watching cards that left the viewport while queued.
            if (!near) return
            observer?.disconnect()
            await prepare()
          }, signal)
        },
        { rootMargin: '120px' },
      )
      observer.observe(target)
    }
    return () => {
      observer?.disconnect()
      controller.abort()
      if (result) URL.revokeObjectURL(result)
    }
  }, [assetId, direct, mediaType, start, page, gallery])

  const url = thumb.failed ? '' : direct || thumb.url
  const audio = mediaType === 'audio'
  const pdf = mediaType === 'pdf'
  const video = mediaType === 'video'
  const duration = assetDuration(c)
  const Icon = pdf ? FileText : audio ? AudioLines : video ? Film : thumb.failed ? ImageOff : ImageIcon
  const label = 'Preview ' + titleOf(c)
  const details = assetSummary(c)
  return (
    <button
      ref={button}
      type="button"
      className={'ap-preview ap-' + variant + ' ap-' + mediaType}
      title={label + ' · ' + details}
      aria-label={label}
      draggable={false}
      onPointerDown={stop}
      onMouseDown={stop}
      onDoubleClick={stop}
      onDragStart={(e) => {
        stop(e)
        e.preventDefault()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') stop(e)
      }}
      onClick={(e) => {
        stop(e)
        open()
      }}
    >
      {url ? (
        <img
          className="ap-picture"
          src={url}
          draggable={false}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => show({ failed: true })}
        />
      ) : (
        <Icon className="ap-symbol" size={gallery ? 42 : 22} strokeWidth={1.7} aria-hidden />
      )}
      {(audio || video) && (
        <span className="ap-play" aria-hidden>
          <Play size={gallery ? 20 : 12} fill="currentColor" />
        </span>
      )}
      {pdf && (
        <span className="ap-stamp" aria-hidden>
          {gallery ? 'PDF · ' : ''}p. {thumb.page ?? page}
        </span>
      )}
      {duration && (
        <span className="ap-stamp" aria-hidden>
          {duration}
        </span>
      )}
      {gallery && thumb.failed && <span className="ap-unavailable">Preview unavailable</span>}
      {gallery && (
        <span className="ap-expand" aria-hidden>
          <Maximize2 size={15} />
        </span>
      )}
    </button>
  )
}
