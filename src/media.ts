import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { clip, type Card } from './model'
import { positive } from './nodes'

type Excerpt = Pick<Card, 'start' | 'end'>
type Range = { start: number; end?: number; error?: string }

export function playbackRange(c: Excerpt, duration?: number): Range {
  const start = c.start ?? 0
  const limit = duration && Number.isFinite(duration) && duration > 0 ? duration : undefined
  if (
    !Number.isFinite(start) ||
    start < 0 ||
    (c.end != null && (!Number.isFinite(c.end) || c.end <= start))
  )
    return { start: 0, error: 'Check the In and Out times.' }
  if (limit != null && start >= limit)
    return { start, error: 'In exceeds the file length. Edit the range.' }
  return { start, end: limit == null ? c.end : Math.min(c.end ?? limit, limit) }
}

type Transport = Pick<HTMLMediaElement, 'currentTime' | 'paused' | 'pause'>
export function applyRange(media: Transport, range: Range, replay = false) {
  const { start, end, error } = range
  if (error) {
    media.pause()
    return start
  }
  if (end != null && media.currentTime >= end) {
    if (replay) media.currentTime = start
    else {
      if (!media.paused) media.pause()
      if (media.currentTime > end) media.currentTime = end
    }
  } else if (media.currentTime < start) media.currentTime = start
  return media.currentTime
}

export function playbackError(code?: number, name?: string) {
  if (name === 'NotAllowedError') return 'Press play again to allow playback.'
  if (code === 2) return 'Network error. Check the file link.'
  if (code === 3) return 'Decoding failed. Try another format.'
  if (code === 4 || name === 'NotSupportedError') return 'File unavailable or format not supported.'
  return 'Playback failed. Check the file or link.'
}

// A PDF selected by extension can arrive with no MIME label. Never frame a blob as HTML.
export async function pdfFile(file: Blob) {
  if (!(await file.slice(0, 8).text()).startsWith('%PDF-')) return
  return file.type === 'application/pdf' ? file : file.slice(0, file.size, 'application/pdf')
}

export function pdfSource(url: string) {
  if (/^(blob:|data:application\/pdf(?:;|,))/i.test(url)) return 'local'
  if (/^https:\/\//i.test(url)) return 'external'
  return 'unavailable'
}

// Only one audible transport, including the expanded preview. Keep playback out of board history.
let playing: HTMLMediaElement | undefined
export function usePlayback(c: Card, src: string | undefined, inline: boolean) {
  const ref = useRef<HTMLMediaElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [duration, setDuration] = useState<number>()
  const [position, setPosition] = useState(c.start ?? 0)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const range = playbackRange(c, duration ?? positive(c, 'duration'))
  function cancel() {
    window.clearTimeout(timer.current)
  }
  function check(media: HTMLMediaElement, replay = false) {
    cancel()
    if (media.readyState < 1) return
    const bounds = playbackRange(c, media.duration)
    setPosition(applyRange(media, bounds, replay))
    if (bounds.error) setError(bounds.error)
    // timeupdate can lag a short excerpt by 250ms. Recheck against the actual media clock.
    if (!media.paused && !media.seeking && c.end != null && bounds.end != null && media.playbackRate > 0) {
      const delay = ((bounds.end - media.currentTime) * 1000) / media.playbackRate
      if (delay > 0 && delay < 1000)
        timer.current = window.setTimeout(() => check(media), Math.max(12, delay))
    }
  }
  function fail(message: string) {
    cancel()
    setBusy(false)
    setActive(false)
    setError(message)
  }
  function toggle() {
    const m = ref.current
    if (!m) return
    if (!m.paused) {
      m.pause()
      return
    }
    setError('')
    if (m.error) m.load()
    check(m, true)
    if (m.readyState >= 1 && playbackRange(c, m.duration).error) return
    setBusy(true)
    m.play().catch((err) => {
      if (m === ref.current && err.name !== 'AbortError') fail(playbackError(m.error?.code, err.name))
    })
  }
  useEffect(() => {
    const media = ref.current
    if (!media || !src) return
    if (inline && media.paused) toggle()
    return () => {
      cancel()
      if (playing === media) playing = undefined
      media.pause()
    }
  }, [src, inline])
  function sync(e: SyntheticEvent<HTMLMediaElement>) {
    check(e.currentTarget)
  }
  const events = {
    onLoadedMetadata(e: SyntheticEvent<HTMLMediaElement>) {
      setDuration(e.currentTarget.duration)
      check(e.currentTarget)
    },
    onDurationChange(e: SyntheticEvent<HTMLMediaElement>) {
      setDuration(e.currentTarget.duration)
    },
    onPlay(e: SyntheticEvent<HTMLMediaElement>) {
      const media = e.currentTarget
      if (playing && playing !== media) playing.pause()
      playing = media
      setError('')
      setActive(true)
      check(media, true)
    },
    onPlaying(e: SyntheticEvent<HTMLMediaElement>) {
      setBusy(false)
      check(e.currentTarget)
    },
    onPause() {
      cancel()
      setActive(false)
      setBusy(false)
    },
    onWaiting(e: SyntheticEvent<HTMLMediaElement>) {
      cancel()
      setBusy(!e.currentTarget.paused)
    },
    onError(e: SyntheticEvent<HTMLMediaElement>) {
      fail(playbackError(e.currentTarget.error?.code))
    },
    onSeeking: sync,
    onSeeked: sync,
    onTimeUpdate: sync,
    onRateChange: sync,
  }
  return {
    events,
    ref,
    range,
    position,
    active,
    busy,
    error,
    toggle,
    seek(seconds: number) {
      if (!ref.current || range.end == null || range.error || !Number.isFinite(seconds)) return
      ref.current.currentTime = clip(seconds, range.start, range.end)
      check(ref.current)
    },
  }
}
