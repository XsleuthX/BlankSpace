import { useState, useEffect } from 'react'
import { get, set } from 'idb-keyval'
import { imageBlob, type Fields, useJob } from './Creative'
import { createPictures } from './ai'
import { colors, linked } from './creative'
import { titleOf, web, type Card } from './model'
import { stash, transientStorage } from './studioStore'
import { findPhotos } from './photoResearch'
import type { WebLink } from './personal.mjs'
import { useMedia } from './Cards'

type Version = Pick<Card, 'assetId' | 'url' | 'mediaType' | 'meta'>
function Thumbnail({ item }: { item: Version }) {
  const url = useMedia(item as Card)
  return url ? <img loading="lazy" src={url} referrerPolicy="no-referrer" /> : null
}
export function ImageStudio({ c, b, change, action }: Fields) {
  const [query, setQ] = useState(''),
    [results, photos] = useState<WebLink[]>([]),
    [prompt, type] = useState(''),
    [style, look] = useState(''),
    [size, ratio] = useState('1536x864'),
    [quality, level] = useState('low'),
    [n, num] = useState(1)
  const [refs, choose] = useState<string[]>([]),
    [versions, save] = useState<Version[]>([]),
    [confirm, review] = useState(false)
  const key = 'image-history/' + b.id + '/' + c.id,
    job = useJob(),
    inputs = linked(c, b)
  const pal = colors(inputs.find((t) => t.kind === 'palette' || t.meta?.palette))
  const available = [c, ...inputs].filter((x) => x.mediaType === 'image' && (x.assetId || x.url)),
    files = available.filter((x) => refs.includes(x.id))
  const current: Version = { assetId: c.assetId, url: c.url, mediaType: c.mediaType, meta: c.meta }
  useEffect(() => {
    let live = true
    if (!transientStorage())
      void get(key)
        .then((v) => {
          if (live && Array.isArray(v)) save(v)
        })
        .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  useEffect(
    () => review(false),
    [prompt, size, quality, style, n, refs, pal.join(), files.map((f) => f.assetId || f.url).join()],
  )
  function apply(next: Version, more: Version[] = []) {
    const v = [next, ...more, ...(c.mediaType ? [current] : []), ...versions]
      .filter(
        (x, i, a) => a.findIndex((y) => (x.assetId ? x.assetId === y.assetId : x.url === y.url)) === i,
      )
      .slice(0, 12)
    save(v)
    if (!transientStorage()) void set(key, v).catch(() => {})
    change({
      assetId: next.assetId,
      url: next.url,
      mediaType: 'image',
      media: undefined,
      meta: { ...next.meta, mapSize: c.meta?.mapSize },
    })
  }
  return (
    <div className="creativeFields">
      <details>
        <summary>Search photographs</summary>
        <input placeholder="Public keywords" value={query} onChange={(e) => setQ(e.target.value)} />
        <button
          disabled={job.busy || !query.trim()}
          onClick={() =>
            job.run(async (s) => {
              const r = await findPhotos(query, s)
              photos(r)
              if (!r.length) throw Error('No photos found.')
            })
          }
        >
          Search Openverse
        </button>
        {results.map((x) => (
          <div key={x.url}>
            <img src={web(x.preview)} loading="lazy" referrerPolicy="no-referrer" />
            <a target="_blank" rel="noreferrer" href={x.url}>
              {x.title} · {x.credit} · {x.licence}
            </a>
            <button
              onClick={() =>
                apply({
                  url: web(x.preview),
                  mediaType: 'image',
                  meta: {
                    provenance: 'Photograph',
                    sourcePage: x.url,
                    credit: x.credit,
                    licence: x.licence,
                    licenceURL: x.licenceURL,
                  },
                })
              }
            >
              Use preview
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>Generate with AI</summary>
        <textarea
          aria-label="Image prompt"
          placeholder="Describe the image or change…"
          maxLength={3500}
          value={prompt}
          onChange={(e) => type(e.target.value)}
        />
        <input
          aria-label="Image style"
          placeholder="Optional style"
          maxLength={130}
          value={style}
          onChange={(e) => look(e.target.value)}
        />
        <div className="line35">
          <select aria-label="Aspect ratio" value={size} onChange={(e) => ratio(e.target.value)}>
            {['1536x864', '864x1536', '1024x1024', '1536x1024', '1024x1536'].map((k, i) => (
              <option key={k} value={k}>
                {['16:9', '9:16', '1:1', '3:2', '2:3'][i]}
              </option>
            ))}
          </select>
          <select aria-label="Quality" value={quality} onChange={(e) => level(e.target.value)}>
            {['low', 'medium', 'high'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select aria-label="Variations" value={n} onChange={(e) => num(Number(e.target.value))}>
            {[1, 2, 3].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
        {!!pal.length && <small>Wired colors · {pal.join(' ')}</small>}
        {available.map((x) => (
          <label key={x.id} className="line35">
            <input
              type="checkbox"
              checked={refs.includes(x.id)}
              disabled={!refs.includes(x.id) && files.length >= 4}
              onChange={(e) =>
                choose(e.target.checked ? [...refs, x.id] : refs.filter((v) => v !== x.id))
              }
            />
            {x.id === c.id ? 'Edit current image' : 'Reference · ' + titleOf(x)}
          </label>
        ))}
        <small>
          Wire an image or palette to use it here. Up to four checked images go to OpenAI with your
          prompt, style and colors. Remote references must allow browser access.
        </small>
        {confirm ? (
          <>
            <p>
              Send {files.length} images and request {n} paid {quality} quality {size} output(s) from
              OpenAI GPT Image 2.6 Flare? Price varies with inputs and output.
            </p>
            <button
              className="primary"
              disabled={job.busy}
              onClick={() =>
                job.run(async (s) => {
                  review(false)
                  const blobs = await Promise.all(files.map(imageBlob))
                  const images = await createPictures(
                    [prompt, style, pal.length ? 'Palette: ' + pal.join(' ') : '']
                      .filter(Boolean)
                      .join('\n'),
                    size,
                    quality,
                    n,
                    blobs,
                    s,
                  )
                  const options = await Promise.all(
                    images.map(async (file) => {
                      const img = await createImageBitmap(file)
                      const meta = {
                        width: img.width,
                        height: img.height,
                        provenance: files.some((f) => f.id === c.id) ? 'AI Edited' : 'AI Generated',
                        model: 'gpt-image-2.6-flare',
                      }
                      img.close()
                      return { assetId: await stash(file), mediaType: 'image' as const, meta }
                    }),
                  )
                  s.throwIfAborted()
                  apply(options[0], options.slice(1))
                })
              }
            >
              Confirm generation
            </button>
            <button onClick={() => review(false)}>Cancel</button>
          </>
        ) : (
          <button disabled={job.busy || !prompt.trim()} onClick={() => review(true)}>
            Review generation
          </button>
        )}
      </details>
      {job.message}
      {versions.length > 0 && (
        <details>
          <summary>Image history · {versions.length}</summary>
          <small>Local history. Only the current image is exported.</small>
          <div className="swatches35">
            {versions.map((v, i) => (
              <button key={i} title={'Use version ' + (i + 1)} onClick={() => apply(v)}>
                <Thumbnail item={v} />
              </button>
            ))}
          </div>
        </details>
      )}
      {inputs.some((t) => t.kind === 'scene') && c.mediaType === 'image' && (
        <button onClick={() => action('Image shot', c.id)}>Add image to scene</button>
      )}
    </div>
  )
}
