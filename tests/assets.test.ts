import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { assetDuration, assetPage, assetSummary, hasAsset } from '../src/assets'
import { card } from '../src/model'

test('Preview eligibility follows the attachment across card types, including locked material', () => {
  for (const kind of ['quote', 'shot', 'clip', 'reference'] as const) {
    assert.equal(hasAsset(card({ kind, assetId: 'abc', mediaType: 'video', locked: true })), true)
    assert.equal(
      hasAsset(card({ kind, mediaType: 'audio', url: 'https://media.example.net/interview.wav' })),
      true,
    )
  }
  for (const c of [
    card({ kind: 'video' }),
    card({ assetId: 'abc' }),
    card({ mediaType: 'video', assetId: '  ' }),
    card({ mediaType: 'pdf', url: 'http://example.com/article.pdf' }),
    card({ mediaType: 'pdf', url: 'javascript:foo()' }),
    card({ mediaType: 'image', url: 'https://user:pass@example.org/pic.jpg' }),
    card({ kind: 'source', url: 'https://example.org/' }),
  ]) {
    assert.equal(hasAsset(c), false)
    assert.equal(assetSummary(c), '')
  }
  assert.equal(hasAsset(card({ mediaType: 'pdf', url: 'https://example.org/page.pdf' })), true)
})

test('Clip lengths and precise source ranges remain distinct from the full duration', () => {
  const c = card({
    assetId: 'studioVideo',
    mediaType: 'video',
    meta: { duration: 8, width: 480, height: 270 },
  })
  assert.equal(assetDuration(c), '00:08')
  assert.equal(assetSummary(c), 'Video · 00:08 · 480 × 270')
  const clip = card({ ...c, kind: 'clip', start: 1.4, end: 4.95 })
  assert.equal(assetDuration(clip), '00:03.55')
  assert.equal(assetSummary(clip), 'Video · 00:01.4–00:04.95 · 480 × 270')
  assert.equal(assetDuration({ ...clip, end: undefined }), '00:06.6')
  assert.equal(assetDuration({ ...clip, end: 1 }), '')
  assert.equal(assetDuration({ ...clip, start: NaN }), '')
  assert.equal(assetSummary({ ...clip, mediaType: 'audio', start: 0, end: 3 }), 'Audio · 00:00–00:03')
})

test('PDF pages and image details are brief and independent of card layout bounds', () => {
  const pdf = card({ kind: 'reference', mediaType: 'pdf', assetId: 'local-file', meta: { page: 4 } })
  assert.equal(assetSummary(pdf), 'PDF · p. 4')
  for (const page of [undefined, 0, -1, NaN, Infinity, 'invalid'])
    assert.equal(assetPage({ ...pdf, meta: { page } }), 1)
  const shot = card({
    kind: 'shot',
    mediaType: 'image',
    assetId: 'city',
    meta: { credit: 'Street\n  archive' },
  })
  assert.equal(assetSummary(shot), 'Image · Street archive')
  assert.equal(assetSummary({ ...shot, meta: { width: 400, height: 320 } }), 'Image · 400 × 320')
  assert.ok(assetSummary({ ...shot, meta: { credit: 'x'.repeat(255) } }).length < 55)
})

test('All three surfaces expose an enabled button and defer remote recordings and PDFs', async () => {
  const hook = registerHooks({
    load(url, ctx, next) {
      if (/\.(webp|pdf|webm|mp3|css)(\?.*)?$/.test(url))
        return { shortCircuit: true, format: 'module', source: 'export default "sample.webp"' }
      return next(url, ctx)
    },
  })
  try {
    const { AssetPreview } = await import('../src/AssetPreview')
    for (const variant of ['gallery', 'row', 'map'] as const) {
      for (const mediaType of ['video', 'audio', 'pdf', 'image'] as const) {
        const c = card({
          kind: 'quote',
          title: 'Field interview',
          locked: true,
          mediaType,
          url: 'https://example.net/asset',
          meta: { duration: 8 },
        })
        const markup = renderToStaticMarkup(createElement(AssetPreview, { c, variant, open() {} }))
        assert.match(markup, /<button/)
        assert.match(markup, /aria-label="Preview Field interview"/)
        assert.doesNotMatch(markup, /disabled|autoplay|<video|<audio|<iframe/i)
        if (mediaType === 'image') assert.match(markup, /referrerPolicy="no-referrer"/i)
        else assert.doesNotMatch(markup, /example\.net/)
        if (mediaType === 'audio' || mediaType === 'video') assert.match(markup, /00:08/)
      }
      const c = card({ mediaType: 'video', assetId: 'studioVideo', meta: { posterId: 'studioPoster' } })
      const markup = renderToStaticMarkup(createElement(AssetPreview, { c, variant, open() {} }))
      assert.match(markup, /src="sample.webp"/)
    }
  } finally {
    hook.deregister()
  }
})
