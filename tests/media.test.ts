import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { card, type Card } from '../src/model'
import { playbackRange, applyRange, playbackError, pdfSource, pdfFile } from '../src/media'

test('Source limits work before metadata, with partial ranges and after relinking a shorter file', () => {
  const clip = { start: 14.4, end: 19.2 }
  assert.deepEqual(playbackRange(clip), clip)
  assert.deepEqual(playbackRange(clip, Infinity), clip)
  assert.deepEqual(playbackRange(clip, 18), { start: 14.4, end: 18 })
  assert.deepEqual(playbackRange({ end: 9 }, 82), { start: 0, end: 9 })
  assert.deepEqual(playbackRange({ start: 8 }, 10), { start: 8, end: 10 })
  assert.deepEqual(playbackRange({}, 3), { start: 0, end: 3 })
  assert.match(playbackRange(clip, 14).error || '', /length/)
  for (const c of [
    { start: -1 },
    { start: NaN },
    { end: Infinity },
    { start: 2, end: 1 },
    { start: 4, end: 4 },
  ])
    assert.ok(playbackRange(c).error)
})

test('Playing and scrubbing respect In and Out. Replay goes back to In.', () => {
  const bounds = playbackRange({ start: 2.125, end: 5.75 })
  const media = {
    currentTime: 0,
    paused: false,
    pause() {
      this.paused = true
    },
  }
  assert.equal(applyRange(media, bounds), 2.125)
  media.currentTime = 3
  assert.equal(applyRange(media, bounds, true), 3)
  assert.equal(media.paused, false)
  media.currentTime = 5.82
  assert.equal(applyRange(media, bounds), 5.75)
  assert.equal(media.paused, true)
  assert.equal(applyRange(media, bounds, true), 2.125)
  media.currentTime = 0
  assert.equal(applyRange(media, bounds), 2.125)
  media.paused = false
  applyRange(media, playbackRange({ start: 98 }, 12))
  assert.equal(media.paused, true)
})

test('Distinguishes media failures and limits PDF embedding to local sources', () => {
  assert.match(playbackError(2), /Network/)
  assert.match(playbackError(3), /Decoding/)
  assert.match(playbackError(4), /format/)
  assert.match(playbackError(undefined, 'NotAllowedError'), /play again/)
  assert.equal(pdfSource('blob:https://example.com/123'), 'local')
  assert.equal(pdfSource('data:application/pdf;base64,JVBERg=='), 'local')
  assert.equal(pdfSource('https://example.com/file.pdf'), 'external')
  for (const url of [
    'http://example.com/doc',
    'javascript:alert(0)',
    'data:text/html,',
    'data:application/pdfx,',
  ])
    assert.equal(pdfSource(url), 'unavailable')
})

test('PDFs with missing MIME labels are typed before use and HTML mislabeled as PDF is rejected', async () => {
  const pdf = new Blob(['%PDF-1.5'])
  const typed = await pdfFile(pdf)
  assert.equal(typed?.type, 'application/pdf')
  assert.equal(await typed?.text(), '%PDF-1.5')
  assert.equal(await pdfFile(new Blob(['<html></html>'], { type: 'application/pdf' })), undefined)
})

test('Canvas defers native media until Play, preserves clip text and exposes accessible controls', async () => {
  // Node has no CSS or image loader. Stub only the static resources imported by the example board.
  const hook = registerHooks({
    load(url, ctx, next) {
      if (/\.(css|webp|jpg|jpeg|png|webm|wav|mp4|mp3|pdf)(?:\?.*)?$/.test(url))
        return {
          shortCircuit: true,
          format: 'module',
          source: url.includes('.pdf')
            ? 'export default "data:application/pdf;base64,JVBERg=="'
            : 'export default "sample"',
        }
      return next(url, ctx)
    },
  })
  try {
    const { Face, MediaPreview } = await import('../src/Cards')
    const render = (c: Card, map = false) =>
      renderToStaticMarkup(createElement(Face, { c, map, change() {}, open() {} }))
    for (const mediaType of ['audio', 'video'] as const) {
      for (const kind of [mediaType, 'clip', 'quote'] as const) {
        const c = card({
          kind,
          title: 'Shop owner',
          speaker: 'Lin',
          body: '你好',
          translation: 'Hello',
          mediaType,
          url: 'https://example.org/source.webm',
          start: 14.4,
          end: 19.2,
        })
        const html = render(c)
        assert.match(html, new RegExp('<' + mediaType + ' '))
        assert.match(html, /preload="none"/)
        assert.doesNotMatch(html, /src=|example.org/)
        for (const label of ['Play', 'Mute', 'Seek', 'Expand player'])
          assert.ok(html.includes('aria-label="' + label + '"'))
        for (const part of ['Shop owner', '你好', 'Hello', '00:14.400', '00:19.200'])
          assert.ok(html.includes(part))
        assert.doesNotMatch(render(c, true), /<(audio|video) /)
        const preview = renderToStaticMarkup(createElement(MediaPreview, { c }))
        assert.match(preview, /controls=""/)
        assert.match(preview, /https:\/\/example.org\/source.webm/)
      }
    }
    for (const kind of ['image', 'audio', 'video', 'pdf'] as const)
      assert.match(render(card({ kind })), /Choose a file or paste a link/)
    const local = card({ kind: 'pdf', mediaType: 'pdf', assetId: 'studioPDF' })
    assert.match(render(local), /bs-reader/)
    const video = card({
      kind: 'video',
      mediaType: 'video',
      assetId: 'studioVideo',
      meta: { posterId: 'studioPoster' },
    })
    assert.match(render(video), /poster="sample"/)
    const document = renderToStaticMarkup(createElement(MediaPreview, { c: local }))
    assert.match(document, /bs-reader/)
    assert.match(document, /Download PDF/)
    const remote = card({ kind: 'pdf', mediaType: 'pdf', url: 'https://example.org/doc.pdf' })
    const html = renderToStaticMarkup(createElement(MediaPreview, { c: remote }))
    assert.match(render(remote), /Load preview/)
    assert.match(html, /Open PDF/)
    assert.doesNotMatch(html, /<iframe/)
  } finally {
    hook.deregister()
  }
})
