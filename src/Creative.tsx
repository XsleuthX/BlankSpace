import { useEffect, useState, useRef } from 'react'
import { web, titleOf, type Board, type Card } from './model'
import {
  linked,
  colors,
  hex,
  rgb,
  hsl,
  colourHex,
  fromHSL,
  startColors,
  quantize,
  dataFor,
  formats,
  parseGrid,
  toCSV,
  rowSources,
  researchData,
} from './creative'
import { requestResearch, requestChat } from './ai'
import { getBlob, stash } from './studioStore'
import { frames } from './sample'
import './creative.css'
export type Fields = {
  c: Card
  b: Board
  change: (p: Partial<Card>, field?: string) => void
  action: (k: string, id: string) => void
}
export function useJob() {
  const [error, report] = useState(''),
    [busy, wait] = useState(false),
    controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function run(task: (s: AbortSignal) => Promise<void>) {
    if (controller.current) return
    const ctrl = new AbortController()
    controller.current = ctrl
    report('')
    wait(true)
    try {
      await task(ctrl.signal)
    } catch (e) {
      report(
        ctrl.signal.aborted
          ? 'Cancelled. Requests already sent may be billed.'
          : e instanceof Error
            ? e.message
            : 'Could not complete request.',
      )
    } finally {
      controller.current = null
      wait(false)
    }
  }
  return {
    busy,
    run,
    message: (
      <>
        {busy && (
          <button type="button" onClick={() => controller.current?.abort()}>
            Working… Cancel
          </button>
        )}
        {error && <small role="alert">{error}</small>}
      </>
    ),
  }
}
export async function imageBlob(c: Card) {
  const id = c.assetId
  const file =
    id && !Object.hasOwn(frames, id)
      ? await getBlob(id)
      : await (async () => {
          const url = id ? frames[id] : web(c.url)
          if (!url) throw Error('Choose an image first.')
          const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
          if (!r.ok) throw Error('Image unavailable. Upload a local copy.')
          return r.blob()
        })()
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15000000)
    throw Error('Use JPEG, PNG or WebP up to 15 MB.')
  return file
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
async function png(svg: Blob, w: number, h: number) {
  const url = URL.createObjectURL(svg),
    img = new Image()
  img.src = url
  try {
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG failed')))),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
export function Plot({ c, inputs }: { c: Card; inputs: Card[] }) {
  const ref = useRef<HTMLDivElement>(null),
    [error, report] = useState('')
  const { data, paint } = dataFor(c, inputs)
  useEffect(() => {
    let done = false,
      dispose = () => {}
    const el = ref.current!
    const resize = new ResizeObserver(async () => {
      try {
        const { draw } = await import('./chartEngine')
        if (done || !el.clientWidth || !el.clientHeight) return
        dispose()
        const chart = draw(el, c, inputs)
        dispose = () => chart.dispose()
        report('')
      } catch (e) {
        if (!done) report(e instanceof Error ? e.message : 'Check data')
      }
    })
    resize.observe(el)
    return () => {
      done = true
      resize.disconnect()
      dispose()
    }
  }, [c.title, c.meta, c.color, data.body, data.meta, paint.join()])
  return (
    <div className="plotWrap">
      <div ref={ref} className="plot35" aria-label={'Chart · ' + titleOf(c)} />
      {error && <small>{error}</small>}
    </div>
  )
}
export function CreativeFace({ c, inputs }: { c: Card; inputs: Card[] }) {
  if (c.kind === 'chart') return <Plot c={c} inputs={inputs} />
  if (c.kind === 'palette')
    return (
      <div className="swatchCard">
        <strong>{titleOf(c)}</strong>
        <div>
          {colors(c).map((v, i) => (
            <div key={i}>
              <i style={{ background: v }} />
              <small>{v}</small>
              <small>{rolesOf(c)[i]}</small>
            </div>
          ))}
        </div>
      </div>
    )
  try {
    return (
      <div className="dataFace">
        <strong>{titleOf(c)}</strong>
        <table>
          <tbody>
            {parseGrid(c.body)
              .slice(0, 9)
              .map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    )
  } catch {
    return <p>Edit table data</p>
  }
}
function rolesOf(c: Card) {
  return Array.isArray(c.meta?.roles) ? c.meta.roles.map((v) => String(v).slice(0, 40)) : []
}
export function PaletteEditor({ c, b, change, action }: Fields) {
  const [n, choose] = useState(0),
    [format, mode] = useState('HEX'),
    [prompt, ask] = useState(''),
    [suggest, review] = useState('')
  const job = useJob(),
    arr = colors(c),
    list = arr.length ? arr : startColors,
    roles = rolesOf(c),
    index = Math.min(n, list.length - 1),
    v = list[index],
    images = linked(c, b).filter((x) => x.mediaType === 'image')
  function save(values: string[], labels = roles) {
    change({ body: values.join('\n'), meta: { ...c.meta, palette: true, roles: labels } }, 'swatch')
  }
  function update(s: string) {
    if (hex(s)) save(list.map((x, i) => (i === index ? s : x)))
  }
  function move(dir: number) {
    const a = list.slice(),
      to = index + dir,
      r = list.map((_, i) => roles[i] || '')
    a.splice(to, 0, ...a.splice(index, 1))
    r.splice(to, 0, ...r.splice(index, 1))
    save(a, r)
    choose(to)
  }
  const nums = format === 'RGB' ? rgb(v) : hsl(v)
  const Eye = (window as any).EyeDropper
  function harmony(step: number) {
    const [h, s, l] = hsl(v)
    save(
      [
        v,
        ...(step === 180
          ? [fromHSL([(h + 180) % 360, s, l])]
          : [-2, -1, 1, 2].map((x) => fromHSL([(h + x * step + 360) % 360, s, l]))),
      ],
      [],
    )
    choose(0)
  }
  return (
    <div className="creativeFields">
      <div className="swatches35">
        {list.map((x, i) => (
          <button
            key={i}
            aria-pressed={index === i}
            aria-label={'Swatch ' + (i + 1)}
            style={{ background: x }}
            title={x}
            onClick={() => choose(i)}
          />
        ))}
      </div>
      <div className="line35">
        <input type="color" aria-label="Pick color" value={v} onChange={(e) => update(e.target.value)} />
        <select aria-label="Color format" value={format} onChange={(e) => mode(e.target.value)}>
          {['HEX', 'RGB', 'HSL'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {format === 'HEX' ? (
          <input
            key={v + index}
            aria-label="HEX"
            defaultValue={v}
            onBlur={(e) => {
              update(e.target.value)
              if (!hex(e.target.value)) e.target.value = v
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        ) : (
          nums.map((x, i) => (
            <input
              type="number"
              min={0}
              max={format === 'RGB' ? 255 : i === 0 ? 360 : 100}
              aria-label={format[i]}
              key={i}
              value={x}
              onChange={(e) => {
                const next = nums.slice()
                next[i] = Number(e.target.value)
                update(format === 'RGB' ? colourHex(next) : fromHSL(next))
              }}
            />
          ))
        )}
      </div>
      <label>
        Swatch role
        <input
          value={roles[index] || ''}
          placeholder="Accent"
          onChange={(e) => {
            roles[index] = e.target.value
            save(list, roles)
          }}
        />
      </label>
      <div className="line35">
        <button disabled={!index} onClick={() => move(-1)}>
          ←
        </button>
        <button disabled={index === list.length - 1} onClick={() => move(1)}>
          →
        </button>
        <button
          disabled={list.length >= 12}
          onClick={() => {
            save([...list, v])
            choose(list.length)
          }}
        >
          + Color
        </button>
        <button
          disabled={list.length < 2}
          onClick={() =>
            save(
              list.filter((_, i) => i !== index),
              roles.filter((_, i) => i !== index),
            )
          }
        >
          Remove
        </button>
        {Eye && (
          <button onClick={() => job.run(async () => update((await new Eye().open()).sRGBHex))}>
            Eyedropper
          </button>
        )}
      </div>
      <div className="line35">
        <button onClick={() => harmony(180)}>Complement</button>
        <button onClick={() => harmony(25)}>Analogous</button>
      </div>
      <small>Wire images to extract colors. Wire a chart to style it automatically.</small>
      {!!images.length && (
        <button
          onClick={() =>
            job.run(async (signal) => {
              const buf = document.createElement('canvas')
              buf.width = 80
              buf.height = 80 * Math.min(8, images.length)
              const ctx = buf.getContext('2d')!
              for (const [i, img] of images.slice(0, 8).entries()) {
                const bmp = await createImageBitmap(await imageBlob(img))
                ctx.drawImage(bmp, 0, i * 80, 80, 80)
                bmp.close()
              }
              const result = quantize(ctx.getImageData(0, 0, 80, buf.height).data)
              signal.throwIfAborted()
              if (!result.length) throw Error('No opaque pixels.')
              save(result, [])
              choose(0)
            })
          }
        >
          Extract from {Math.min(images.length, 8)} images
        </button>
      )}
      <button onClick={() => action('Apply swatch ' + v, c.id)}>Apply color to wired cards</button>
      <details>
        <summary>Apply to specific cards</summary>
        {b.cards
          .filter((x) => x.id !== c.id)
          .map((x) => (
            <label key={x.id} className="line35">
              <input
                type="checkbox"
                checked={Array.isArray(c.meta?.targets) && c.meta.targets.includes(x.id)}
                onChange={(e) => {
                  const ids = Array.isArray(c.meta?.targets) ? c.meta.targets : []
                  change({
                    meta: {
                      ...c.meta,
                      targets: e.target.checked ? [...ids, x.id] : ids.filter((id) => id !== x.id),
                    },
                  })
                }}
              />
              {titleOf(x).slice(0, 45)}
            </label>
          ))}
        <button onClick={() => action('Color selection ' + v, c.id)}>Apply to checked cards</button>
      </details>
      <details>
        <summary>AI art direction</summary>
        <textarea value={prompt} onChange={(e) => ask(e.target.value)} placeholder="Winter in Sichuan" />
        <small>Only the brief and hex colors go to the connected model.</small>
        <button
          disabled={job.busy || !prompt.trim()}
          onClick={() =>
            job.run(async (s) =>
              review(
                await requestChat(
                  {
                    prompt:
                      'Recommend concise art direction for this palette and brief. Give swatch roles, use and contrast. ' +
                      prompt,
                    context: list.join(', '),
                    history: [],
                  },
                  s,
                ),
              ),
            )
          }
        >
          Ask AI · 1 request
        </button>
        {suggest && <p>{suggest}</p>}
      </details>
      <div className="line35">
        {['PNG', 'CSS', 'JSON'].map((k) => (
          <button
            key={k}
            onClick={() =>
              job.run(async () => {
                const svg =
                  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
                  list.length * 180 +
                  '" height="300">' +
                  list
                    .map(
                      (s, i) =>
                        '<rect x="' +
                        180 * i +
                        '" width="180" height="250" fill="' +
                        s +
                        '"/><text x="' +
                        (180 * i + 25) +
                        '" y="285" font-size="26">' +
                        s +
                        '</text>',
                    )
                    .join('') +
                  '</svg>'
                const blob =
                  k === 'PNG'
                    ? await png(new Blob([svg], { type: 'image/svg+xml' }), 180 * list.length, 300)
                    : new Blob([
                        k === 'CSS'
                          ? ':root {\n' +
                            list.map((s, i) => ' --color-' + (i + 1) + ': ' + s + ';').join('\n') +
                            '\n}'
                          : JSON.stringify(
                              list.map((hex, i) => ({ hex, role: roles[i] })),
                              null,
                              2,
                            ),
                      ])
                download(blob, 'palette.' + k.toLowerCase())
              })
            }
          >
            {k}
          </button>
        ))}
      </div>
      {job.message}
    </div>
  )
}

export function DataEditor({ c, b, change, action }: Fields) {
  const chart = c.kind === 'chart',
    inputs = linked(c, b),
    { data } = dataFor(c, inputs),
    m = c.meta || {}
  const [question, setQuestion] = useState(''),
    [proposal, review] = useState<ReturnType<typeof researchData>>(),
    job = useJob()
  const str = (k: string) => (typeof m[k] === 'string' ? String(m[k]) : '')
  const meta = (k: string, v: unknown) => change({ meta: { ...m, [k]: v } }, k)
  const write = (body: string, refs: string[] = [], dirty: number[] = []) =>
    change({ body, meta: { ...m, example: false, rowSources: refs, dirty } }, 'dataset')
  const dirty = Array.isArray(m.dirty) ? m.dirty : []
  let rows: string[][] = [],
    error = ''
  try {
    rows = parseGrid(data.body)
  } catch (e) {
    error = String(e)
  }
  const refs = rowSources(data)
  const [ratio, aspect] = useState('16:9'),
    [custom, dimensions] = useState('5:4')
  async function output(kind: string) {
    const size = ratio === 'Custom' ? custom : ratio
    if (!/^[1-9]\d{0,3}:[1-9]\d{0,3}$/.test(size)) throw Error('Enter an aspect ratio such as 5:4.')
    const [a, z] = size.split(':').map(Number)
    if (Math.max(a, z) > 4 * Math.min(a, z)) throw Error('Use a ratio between 1:4 and 4:1.')
    const w = Math.round((960 * a) / Math.max(a, z)),
      h = Math.round((960 * z) / Math.max(a, z))
    const plot = (await import('./chartEngine')).draw(document.createElement('div'), c, inputs, w, h)
    try {
      const svg = new Blob([plot.renderToSVGString()], { type: 'image/svg+xml' })
      if (kind === 'SVG') download(svg, 'chart.svg')
      else {
        const file = await png(svg, w * 3, h * 3)
        if (kind === 'PNG') download(file, 'chart.png')
        else action('Chart shot ' + (await stash(file)), c.id)
      }
    } finally {
      plot.dispose()
    }
  }
  return (
    <div className="creativeFields">
      {chart && (
        <>
          <label>
            Chart type
            <select
              value={str('chartType') || 'Bar'}
              onChange={(e) => meta('chartType', e.target.value)}
            >
              {formats.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <div className="plotPreview">
            <Plot c={c} inputs={inputs} />
          </div>
          <small>
            {str('chartType') === 'Sankey'
              ? 'Use From, To, Value with no cycles.'
              : str('chartType') === 'Scatter'
                ? 'Use numeric X and Y values.'
                : str('chartType') === 'Stacked bar'
                  ? 'All numeric series are stacked.'
                  : 'Uses the first two columns.'}{' '}
            Wire a palette for custom colors.
          </small>
        </>
      )}
      {data.id !== c.id ? (
        <>
          <b>Live data · {titleOf(data)}</b>
          <button onClick={() => action('Edit', data.id)}>Edit linked table</button>
          <small>Disconnect the data wire to use the chart’s own table.</small>
        </>
      ) : (
        <>
          {!!m.example && <small>Illustrative sample · replace before publishing.</small>}
          <details open={rows.length < 12}>
            <summary>Data grid · {Math.max(0, rows.length - 1)} rows</summary>
            <div className="grid35">
              <table>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((v, j) => (
                        <td key={j}>
                          <input
                            aria-label={'Row ' + (i + 1) + ' column ' + (j + 1)}
                            value={v}
                            onChange={(e) => {
                              rows[i][j] = e.target.value
                              write(toCSV(rows), refs, [...new Set([...dirty, i])])
                            }}
                          />
                        </td>
                      ))}
                      <td>
                        {!!i && (
                          <button
                            disabled={rows.length < 3}
                            aria-label={'Delete row ' + i}
                            onClick={() =>
                              write(
                                toCSV(rows.filter((_, a) => a !== i)),
                                refs.filter((_, a) => a !== i - 1),
                                [0],
                              )
                            }
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 0 && (
              <div className="line35">
                <button
                  disabled={rows.length >= 201}
                  onClick={() =>
                    write(toCSV([...rows, rows[0].map(() => '')]), refs, [...dirty, rows.length])
                  }
                >
                  + Row
                </button>
                <button
                  disabled={rows[0].length >= 12}
                  onClick={() => write(toCSV(rows.map((r, i) => [...r, i ? '0' : 'Series'])), refs, [0])}
                >
                  + Column
                </button>
              </div>
            )}
          </details>
          {error && <small role="alert">{error}</small>}
          <details open={!!error}>
            <summary>Paste data or import CSV</summary>
            <textarea aria-label="Table CSV" value={c.body} onChange={(e) => write(e.target.value)} />
            <input
              type="file"
              accept=".csv,.tsv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f)
                  void job.run(async (s) => {
                    if (f.size > 120000) throw Error('Choose a CSV under 120 KB.')
                    const text = await f.text()
                    const grid = parseGrid(text)
                    s.throwIfAborted()
                    write(toCSV(grid))
                  })
              }}
            />
          </details>
          <details>
            <summary>AI research · find data</summary>
            <textarea
              aria-label="Chart research prompt"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Annual scam losses in Singapore, SGD millions, 2020–2025"
            />
            <small>
              Only this prompt goes to the selected provider for web search. Check units, dates and rows before applying.
            </small>
            <button
              disabled={job.busy || !question.trim()}
              onClick={() =>
                job.run(async (s) => {
                  const r = await requestResearch(
                    {
                      prompt:
                        'Research the following series in a consistent unit. Output one plain line per observation: Label | number | primary web citation. Put the date or category in Label and include the same unit in each label. No tables, missing estimates, totals or commentary. Use inline web citations for EACH row. ' +
                        question,
                      history: [],
                      context: '',
                      research: { web: true, board: false, visuals: [] },
                    },
                    s,
                  )
                  review(researchData(r.answer, r.links))
                })
              }
            >
              Search web · 1 request
            </button>
            {proposal && (
              <>
                <pre>{proposal.body}</pre>
                {proposal.rowSources.map((u, i) => (
                  <a key={i} target="_blank" rel="noreferrer" href={u}>
                    {i + 1} · {new URL(u).hostname}
                  </a>
                ))}
                <button
                  onClick={() => {
                    write(proposal.body, proposal.rowSources)
                    review(undefined)
                  }}
                >
                  Use proposed data
                </button>
                <button onClick={() => review(undefined)}>Discard</button>
              </>
            )}
          </details>
        </>
      )}
      {Array.isArray(m.frameLinks) &&
        m.frameLinks.map((item, i) =>
          web(item) ? (
            <a key={i} href={web(item)} target="_blank" rel="noreferrer">
              Review scene source {i + 1} ↗
            </a>
          ) : null,
        )}
      <details>
        <summary>Sources · {refs.filter(Boolean).length} row links</summary>
        {rows.slice(1).map((r, i) => (
          <label key={i}>
            {r[0]}{' '}
            {refs[i] ? (
              <a href={refs[i]} target="_blank" rel="noreferrer">
                Check source ↗
              </a>
            ) : (
              'Missing source'
            )}{' '}
            {Array.isArray(data.meta?.dirty) &&
            (data.meta.dirty.includes(0) || data.meta.dirty.includes(i + 1))
              ? '· edited'
              : ''}
            {c.id === data.id && (
              <input
                key={i + refs[i]}
                placeholder="Source URL"
                defaultValue={refs[i] || ''}
                onBlur={(e) => {
                  refs[i] = web(e.target.value)
                  meta('rowSources', refs)
                }}
              />
            )}
          </label>
        ))}
      </details>
      {chart ? (
        <>
          <details>
            <summary>Chart design</summary>
            {['subtitle', 'unit', 'xAxis', 'yAxis'].map((key, i) => (
              <label key={key}>
                {['Subtitle', 'Units', 'X axis', 'Y axis'][i]}
                <input value={str(key)} onChange={(e) => meta(key, e.target.value)} />
              </label>
            ))}
            <label>
              Text size
              <input
                type="range"
                min={9}
                max={22}
                value={Number(m.fontSize) || 11}
                onChange={(e) => meta('fontSize', Number(e.target.value))}
              />
            </label>
            <label>
              Labels · enter English / 中文
              <select value={str('language')} onChange={(e) => meta('language', e.target.value)}>
                <option>English</option>
                <option>中文</option>
              </select>
            </label>
            {['grid', 'legend', 'labels', 'round'].map((key, i) => (
              <label key={key} className="line35">
                <input
                  type="checkbox"
                  checked={
                    typeof m[key] === 'boolean'
                      ? !!m[key]
                      : key === 'grid' ||
                        (key === 'labels' && ['Pie', 'Donut'].includes(str('chartType')))
                  }
                  onChange={(e) => meta(key, e.target.checked)}
                />
                {['Grid lines', 'Legend', 'Value labels', 'Round tooltips'][i]}
              </label>
            ))}
          </details>
          <div className="line35">
            <select value={ratio} aria-label="Export aspect" onChange={(e) => aspect(e.target.value)}>
              {['16:9', '9:16', '1:1', '4:3', '3:2', 'Custom'].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            {ratio === 'Custom' && (
              <input
                aria-label="Custom ratio"
                value={custom}
                onChange={(e) => dimensions(e.target.value)}
              />
            )}
            {['SVG', 'PNG'].map((k) => (
              <button key={k} onClick={() => job.run(() => output(k))}>
                {k}
              </button>
            ))}
          </div>
          {inputs.some((x) => x.kind === 'scene') && (
            <button onClick={() => job.run(() => output('Shot'))}>Add chart snapshot to scene</button>
          )}
        </>
      ) : (
        <button onClick={() => action('Chart data', c.id)}>Create linked chart</button>
      )}
      {job.message}
    </div>
  )
}
