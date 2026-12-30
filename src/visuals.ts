import { type Card, titleOf } from './model'
import { frames } from './sample'
import { getBlob } from './studioStore'
import { clock } from './nodes'
export type SnapshotChoice = { id: string; at: number }
export const visualCard = (c: Card) => !!c.assetId && ['video', 'image', 'pdf'].includes(c.mediaType || '')
export function visualLabel(c: Card, at: number) {
  return (
    titleOf(c)
      .replace(/[\r\n]/g, ' ')
      .slice(0, 105) +
    (c.mediaType === 'pdf' ? ' · page ' + at : c.mediaType === 'video' ? ' · ' + clock(at) : '')
  )
}
function raster(width: number, height: number) {
  if (!width || !height || !Number.isFinite(width + height)) throw Error('Missing picture dimensions.')
  const scale = Math.min(1, 1280 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(scale * width))
  canvas.height = Math.max(1, Math.round(scale * height))
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, ctx, scale }
}
function jpeg(canvas: HTMLCanvasElement) {
  for (const q of [0.86, 0.72, 0.54, 0.4]) {
    const data = canvas.toDataURL('image/jpeg', q)
    if (data.length <= 650000 && data.startsWith('data:image/jpeg;base64,')) return data
  }
  throw Error('Snapshot too large. Use a smaller image.')
}
function picture(source: CanvasImageSource, w: number, h: number) {
  const { ctx, canvas } = raster(w, h)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return jpeg(canvas)
}
function waitFor(video: HTMLVideoElement, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(fail, 14000)
    function stop() {
      clearTimeout(timer)
      signal.removeEventListener('abort', fail)
      video.removeEventListener(name, done)
      video.removeEventListener('error', fail)
    }
    function fail() {
      stop()
      reject(Error('Frame unavailable. Try a supported video or a different time.'))
    }
    function done() {
      stop()
      resolve()
    }
    video.addEventListener(name, done)
    video.addEventListener('error', fail)
    signal.addEventListener('abort', fail)
    if (signal.aborted) fail()
  })
}
export async function snapshot(c: Card, at: number, signal: AbortSignal) {
  if (!visualCard(c) || !Number.isFinite(at) || at < 0)
    throw Error('Choose a local file and check the page or time.')
  const label = visualLabel(c, at)
  const key = c.assetId!
  const blob = Object.hasOwn(frames, key)
    ? await (await fetch(frames[key], { signal })).blob()
    : await getBlob(key)
  if (!blob) throw Error('The selected file is missing. Reattach it to the card.')
  signal.throwIfAborted()
  if (c.mediaType === 'pdf') {
    if (!Number.isInteger(at) || at < 1) throw Error('Choose a page starting with 1.')
    const { getDocument } = await import('./pdfEngine')
    const task = getDocument({
      data: new Uint8Array(await blob.arrayBuffer()),
      useWasm: false,
      useSystemFonts: true,
    })
    const abort = () => void task.destroy().catch(() => {})
    signal.addEventListener('abort', abort)
    try {
      const doc = await task.promise
      if (at > doc.numPages) throw Error('Choose page 1 to ' + doc.numPages + '.')
      const page = await doc.getPage(at),
        size = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 1280 / Math.max(size.width, size.height) })
      const { canvas } = raster(viewport.width, viewport.height)
      await page.render({ canvas, viewport }).promise
      return { label, data: jpeg(canvas) }
    } finally {
      signal.removeEventListener('abort', abort)
      await task.destroy().catch(() => {})
    }
  }
  if (c.mediaType === 'image') {
    if (blob.type.includes('svg')) throw Error('Use a raster image such as JPEG or PNG.')
    const image = await createImageBitmap(blob)
    try {
      return { label, data: picture(image, image.width, image.height) }
    } finally {
      image.close()
    }
  }
  const video = document.createElement('video'),
    url = URL.createObjectURL(blob)
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    const ready = waitFor(video, 'loadeddata', signal)
    video.src = url
    await ready
    if (at >= video.duration) throw Error('Choose a frame before ' + clock(video.duration) + '.')
    if (at > 0) {
      const seeking = waitFor(video, 'seeked', signal)
      video.currentTime = at
      await seeking
    }
    return { label, data: picture(video, video.videoWidth, video.videoHeight) }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
