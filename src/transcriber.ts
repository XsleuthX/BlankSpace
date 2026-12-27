import { card, uid, type Card, type ImportResult } from './model.ts'

// Read only editorial fields. Never spread a complete backup into the board:
// V2 files can contain decoded PCM, private comments and provider state.
type RecordLike = Record<string, any>
type Track = 'A' | 'B'
type Cue = { id: string; start: number; end: number; text: string; speaker?: string }
const object = (v: unknown): v is RecordLike => !!v && typeof v === 'object' && !Array.isArray(v)
const rows = (v: unknown): RecordLike[] => (Array.isArray(v) ? v.filter(object) : [])
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const time = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const valid = (s: unknown, e: unknown) => time(s) && time(e) && e > s
const ref = (s: unknown) => str(s).replace(/_B$/, '')
const key = (s: unknown) => (/^[\p{L}\p{N}_.: -]{1,240}$/u.test(str(s)) ? str(s) : '')
const name = (s: unknown) => str(s).split(/[?#]/)[0].split(/[\\/]/).pop() || ''
const speaker = (s: unknown) => str(s).replace(/^S(\d+)$/, 'Speaker $1')
const labels = (values: unknown[]) => [...new Set(values.map(str).filter(Boolean))]
const dialogue = (cues: Cue[]) => cues.map((c) => c.text).join('\n')
const earliest = (cues: Cue[]) => cues.reduce((a, c) => Math.min(a, c.start), Infinity)
const latest = (cues: Cue[]) => cues.reduce((a, c) => Math.max(a, c.end), 0)

function isDocument(v: unknown): boolean {
  return (
    object(v) &&
    object(v.media) &&
    Array.isArray(v.rows) &&
    object(v.mtl) &&
    Array.isArray(v.mtl.clips) &&
    Array.isArray(v.mtl.tracks)
  )
}

export function isTranscriber(raw: any): boolean {
  return (
    object(raw) &&
    (raw.format === 'transcriber-project' ||
      raw.type === 'transcriber_story_assembly' ||
      isDocument(raw) ||
      isDocument(raw.document))
  )
}

// Older Transcriber Story Assembly JSON uses Media Pool snapshots.
function legacyProject(raw: RecordLike) {
  const pool = raw.mediaPool ?? raw.media_pool
  const states = pool?.assetStates ?? pool?.asset_states
  const assets = new Map(rows(pool?.assets).map((a) => [a.media_pool_key, a]))
  const media = Object.create(null)
  for (const id of new Set([...assets.keys(), ...Object.keys(object(states) ? states : {})])) {
    if (!str(id)) continue
    const a = assets.get(id),
      state = states?.[id]
    media[id] = {
      name: a?.name || a?.title || a?.filename || state?.baseName,
      cues: state?.transcriptA,
      cuesB: state?.transcriptB,
      clips: state?.timelineClips,
    }
  }
  return { media, rows: raw.storyRows, mtl: raw.multiTimeline || raw.multi_timeline }
}

function wordText(words: RecordLike[], from: number, to: number) {
  let text = ''
  const cjk = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u
  for (let i = from; i <= to; i++) {
    const token = str(words[i]?.t)
    if (!token) continue
    const last = text.slice(-1)
    const adjacent =
      (cjk.test(last) && cjk.test(token[0])) ||
      /^[，。！？、；：%％‰°]/.test(token) ||
      (/\d/.test(last) && /^[-–—]\d/.test(token))
    text += (text && !adjacent ? ' ' : '') + token
  }
  return text
}

// Cues may be independently timed SRT segments, word ranges, or both.
// A blank textOverride is authoritative, not an invitation to restore deleted words.
function readTrack(asset: RecordLike, track: Track, invalid: () => void): Cue[] {
  const words: RecordLike[] = Array.isArray(asset.words) ? asset.words : []
  const input = rows(track === 'B' ? asset.cuesB : asset.cues)
  const lines: Cue[] = []
  const seen = new Set<string>()
  for (const [i, c] of input.entries()) {
    const bounded =
      Number.isInteger(c.ws) && Number.isInteger(c.we) && c.ws >= 0 && c.we >= c.ws && c.we < words.length
    const first = bounded ? words[c.ws] : null
    const start = c.startOverride ?? c.start ?? first?.s
    const end = c.endOverride ?? c.end ?? (bounded ? words[c.we]?.e : null)
    const text = str(c.textOverride ?? c.text ?? (bounded ? wordText(words, c.ws, c.we) : ''))
    if (!text && (c.textOverride === '' || c.text === '')) continue
    if (!text || !time(start) || !time(end) || end < start) {
      invalid()
      continue
    }
    let id = key(c.id) || 'line-' + track + '-' + i
    if (seen.has(id)) {
      invalid()
      id = uid()
    }
    seen.add(id)
    lines.push({
      id,
      start,
      end: Math.max(end, start + 0.04),
      text,
      speaker: speaker(first?.sp || c.speaker),
    })
  }
  // Raw word-only media: synthesize short, source-timed speech runs.
  if (track === 'A' && !input.length) {
    for (let i = 0; i < words.length;) {
      const first = words[i]
      if (!str(first?.t) || !time(first?.s) || !time(first?.e) || first.e < first.s) {
        invalid()
        i++
        continue
      }
      let j = i
      while (j + 1 < words.length && j - i < 34) {
        const next = words[j + 1]
        if (
          !str(next?.t) ||
          !time(next?.s) ||
          !time(next?.e) ||
          next.e < next.s ||
          next.sp !== first.sp ||
          next.s < first.s ||
          next.s - words[j].e > 2 ||
          /[。！？.!?]$/.test(str(words[j].t))
        )
          break
        j++
      }
      lines.push({
        id: 'words-' + i + '-' + j,
        start: first.s,
        end: Math.max(first.s + 0.04, words[j].e),
        text: wordText(words, i, j),
        speaker: speaker(first.sp),
      })
      i = j + 1
    }
  }
  return lines.sort((a, b) => a.start - b.start)
}

// Prefix maxima also handle nested/overlapping subtitles. A range lookup starts
// with binary search instead of scanning an hour-long transcript for every clip.
function indexTrack(lines: Cue[]) {
  const byId = new Map(lines.map((line) => [ref(line.id), line]))
  let end = 0
  const maxima = lines.map((line) => (end = Math.max(end, line.end)))
  function overlap(start: number, stop: number) {
    const hits: Cue[] = []
    let lo = 0,
      hi = lines.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (maxima[mid] <= start) lo = mid + 1
      else hi = mid
    }
    for (let i = lo; i < lines.length && lines[i].start < stop; i++)
      if (lines[i].end > start) hits.push(lines[i])
    return hits
  }
  return { lines, byId, overlap }
}
type Source = { meta: RecordLike; A: ReturnType<typeof indexTrack>; B: ReturnType<typeof indexTrack> }

function passage(source: Source, a: Cue[], b: Cue[], preferB = false): Partial<Card> {
  const track: Track = b.length && (preferB || !a.length) ? 'B' : 'A'
  const [primary, secondary] = track === 'A' ? [a, b] : [b, a]
  return {
    start: earliest(primary),
    end: latest(primary),
    body: dialogue(primary),
    translation: dialogue(secondary) || undefined,
    speaker: labels(primary.map((c) => c.speaker)).join(', ') || undefined,
    meta: {
      ...source.meta,
      track,
      cueRefs: a.map((c) => c.id),
      cueRefsB: b.map((c) => c.id),
      cues: a,
      cuesB: b,
    },
  }
}

// Keep the native timing of both tracks. A translation may span several A cues
// or be entirely unmatched. Each B line belongs to one passage, never an ordinal.
function passages(source: Source) {
  const groups: { a: Cue[]; b: Cue[]; start: number; end: number }[] = []
  function chunk(lines: Cue[], track: Track) {
    const scale = Math.max(1, Math.ceil(lines.length / 4000))
    let last: (typeof groups)[number] | undefined,
      chars = 0
    for (const c of lines) {
      const items = track === 'A' ? last?.a : last?.b
      if (
        !last ||
        !items ||
        items.length >= 10 * scale ||
        chars + c.text.length > 380 * scale ||
        c.start - last.end > 3 ||
        c.end - last.start > 40 * scale ||
        items[0]?.speaker !== c.speaker
      ) {
        last = { a: [], b: [], start: c.start, end: c.end }
        groups.push(last)
        chars = 0
      }
      ;(track === 'A' ? last.a : last.b).push(c)
      last.end = Math.max(last.end, c.end)
      chars += c.text.length
    }
  }
  chunk(source.A.lines, 'A')
  const unpaired: Cue[] = []
  let at = 0
  for (const c of source.B.lines) {
    while (at < groups.length && groups[at].end <= c.start) at++
    let best = -1,
      shared = 0
    for (let i = at; i < groups.length && groups[i].start < c.end; i++) {
      const duration = Math.min(c.end, groups[i].end) - Math.max(c.start, groups[i].start)
      if (duration > shared) {
        shared = duration
        best = i
      }
    }
    if (best === -1) unpaired.push(c)
    else groups[best].b.push(c)
  }
  chunk(unpaired, 'B')
  return groups.sort((a, b) => a.start - b.start).map((g) => passage(source, g.a, g.b))
}

export function importTranscriber(raw: any, filename: string): ImportResult {
  if (!isTranscriber(raw)) throw Error('Choose a Transcriber project JSON or Story Assembly JSON.')
  if (raw.format === 'transcriber-project' && raw.version !== 1)
    throw Error('Unsupported Transcriber project version. Please export a version 1 project.')
  const legacy = raw.type === 'transcriber_story_assembly'
  const p: RecordLike = legacy
    ? legacyProject(raw)
    : raw.format === 'transcriber-project'
      ? raw.project
      : isDocument(raw)
        ? raw
        : raw.document
  if (!object(p) || !object(p.media) || !Array.isArray(p.rows))
    throw Error('The project is missing its media list or Story rows.')
  const title =
    str(p.ui?.projectName) ||
    str(p.settings?.projectName) ||
    name(filename).replace(/(?:\.transcriber)?\.json$/i, '') ||
    'Transcriber'
  const result: ImportResult = { source: 'Transcriber', title, cards: [], edges: [], warnings: [] }
  let skipped = 0,
    missing = 0,
    refsSkipped = 0,
    hasPCM = false
  const invalid = () => {
    skipped++
  }
  function add(parent: Card | null, props: Partial<Card>) {
    const node = card({ ...props, parentId: parent?.id, meta: { app: 'Transcriber', ...props.meta } })
    result.cards.push(node)
    if (parent) result.edges.push({ id: uid(), from: parent.id, to: node.id })
    return node
  }
  const root = add(null, { kind: 'group', title, body: legacy ? 'Story Assembly' : 'Transcriber project' })
  const sources = new Map<string, Source>()
  function excerpt(
    src: Source | undefined,
    start: any,
    end: any,
    track?: string,
    refs?: unknown,
  ): Partial<Card> {
    const meta = src?.meta
    const range = valid(start, end) ? { start, end } : {}
    if (!src) return { ...range }
    const ids = Array.isArray(refs) ? labels(refs.map(ref)) : []
    const from = (t: Track) => ids.map((i) => src[t].byId.get(i)).filter((c): c is Cue => !!c)
    const preferB = track === 'B' || (!track && ids.length > 0 && !from('A').length && !!from('B').length)
    const linked = from(preferB ? 'B' : 'A')
    // Missing IDs can indicate that a transcript was replaced. Even at the same
    // timecode its current captions are not evidence for the old quotation.
    // Avoid partial dialogue too: dropping a single cue could reverse meaning.
    if (linked.length < ids.length || (Array.isArray(refs) && refs.some((i) => !ref(i)))) {
      missing++
      return { ...range, meta: { ...meta, missingCueRefs: true, track: preferB ? 'B' : 'A' } }
    }
    if (!valid(start, end)) {
      start = earliest(linked)
      end = latest(linked)
    }
    if (!valid(start, end)) return { meta }
    const a = linked.length && !preferB ? linked : src.A.overlap(start, end)
    const b = linked.length && preferB ? linked : src.B.overlap(start, end)
    return { ...passage(src, a, b, preferB), start, end }
  }
  for (const [assetKey, asset] of Object.entries(p.media)) {
    if (!object(asset)) {
      invalid()
      continue
    }
    hasPCM ||= !!asset.pcm
    const assetName = name(asset.name) || 'Source ' + (sources.size + 1)
    const a = readTrack(asset, 'A', invalid),
      b = readTrack(asset, 'B', invalid)
    const clips = rows(asset.clips)
    const sourceId = uid()
    const meta = {
      assetKey: key(assetKey) || sourceId,
      assetName,
      sourceId,
      sourceStartTC: /^\d+:\d\d:\d\d[:;.]\d\d$/.test(str(asset.startTc)) ? str(asset.startTc) : undefined,
      duration: time(asset.duration) ? asset.duration : undefined,
    }
    const src = { meta, A: indexTrack(a), B: indexTrack(b) }
    sources.set(assetKey, src)
    const node = add(root, {
      id: sourceId,
      kind: 'source',
      title: assetName,
      body: 'Sub A · ' + a.length + '    Sub B · ' + b.length + '    Clips · ' + clips.length,
      url:
        asset.type === 'youtube' && /^[\w-]{11}$/.test(str(asset.youtubeId))
          ? 'https://www.youtube.com/watch?v=' + str(asset.youtubeId)
          : undefined,
      meta,
    })
    if (clips.length) {
      const parent = add(node, { kind: 'group', title: 'Source clips', body: assetName })
      for (const c of clips) {
        const start = c.in ?? c.start,
          end = c.out ?? c.end
        if (!valid(start, end)) {
          invalid()
          continue
        }
        const part = excerpt(src, start, end, c.track, c.cueRefs)
        const notes = labels([c.description, c.notes, c.reason]).join('\n')
        add(parent, {
          ...part,
          kind: 'clip',
          title: str(c.label) || assetName,
          body: part.body || notes,
          tags: labels([c.shot, ...str(c.tags).split(/[,，]/)]),
          meta: { ...part.meta, clipId: key(c.id), label: str(c.shot), notes },
        })
      }
    }
    if (a.length || b.length) {
      const parts = passages(src)
      const parent = add(node, {
        kind: 'group',
        title: 'Transcript',
        body: assetName + ' · ' + parts.length + ' passages',
      })
      for (const [i, part] of parts.entries()) {
        const track = part.meta?.track
        add(parent, {
          ...part,
          kind: 'quote',
          title: part.speaker || 'Passage ' + (i + 1),
          tags: part.translation ? ['Sub A', 'Sub B'] : [track === 'B' ? 'Sub B' : 'Sub A'],
        })
      }
    }
  }

  const story = rows(p.rows)
  if (story.length) {
    const parent = add(root, { kind: 'group', title: 'Story', body: title })
    let section = parent,
      number = 0
    for (const row of story) {
      if (row.isSection) {
        section = add(parent, {
          kind: 'group',
          title: str(row.sectionLabel) || str(row.label) || 'Section',
          body: str(row.referenceNote),
        })
        if (!rows(row.cards).length && !row.references?.length) continue
      }
      number++
      const rowId = key(row.id)
      const scene = add(section, {
        kind: 'scene',
        title: str(row.label) || 'Row ' + number,
        body: labels([row.referenceTime, row.referenceNote, row.notes]).join('\n'),
        meta: { rowId, order: number },
      })
      for (const c of rows(row.cards)) {
        const id = c.assetKey || c.media_pool_key
        const src = sources.get(id)
        if (id && !src) missing++
        const track = c.cueTrack ?? c.track
        const start = c.sin ?? c.start,
          end = c.sout ?? c.end
        const hasLinks = Array.isArray(c.cueRefs) && c.cueRefs.length > 0
        const derived = !legacy && c.rangeMode !== 'manual' && hasLinks
        const part: Partial<Card> =
          c.bodyManual === true && !hasLinks
            ? { meta: src?.meta }
            : excerpt(src, derived ? null : start, derived ? null : end, track, c.cueRefs)
        if (part.start == null && valid(start, end)) Object.assign(part, { start, end })
        const body = str(c.body)
        const manual = c.bodyManual || legacy || !['clip', 'cue'].includes(c.kind)
        add(scene, {
          ...part,
          kind: 'story',
          title: str(c.title) || str(c.label) || scene.title,
          body: (manual ? body || part.body : part.body || body) || str(c.notes),
          speaker: speaker(c.speaker) || part.speaker,
          tags: labels([c.label, c.col, part.meta?.missingCueRefs || (id && !src) ? 'Check source' : '']),
          meta: {
            ...part.meta,
            rowId,
            storyCardId: key(c.id),
            clipId: key(c.libraryClipId || c.clipId),
            label: str(c.label),
            col: str(c.col),
            notes: str(c.notes),
            storyKind: str(c.kind),
            missingSource: !!id && !src,
          },
        })
      }
      if (Array.isArray(row.references))
        for (const src of row.references) {
          if (
            typeof src !== 'string' ||
            src.length >= 2_000_000 ||
            !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(src)
          ) {
            refsSkipped++
            continue
          }
          add(scene, {
            kind: 'image',
            title: 'Story reference',
            media: src,
            mediaType: 'image',
            meta: { rowId },
          })
        }
    }
  }
  const timeline = rows(p.mtl?.clips)
    .filter((c) => valid(c.pin ?? c.project_in, c.pout ?? c.project_out))
    .sort((a, b) => (a.pin ?? a.project_in) - (b.pin ?? b.project_in))
  skipped += rows(p.mtl?.clips).length - timeline.length
  if (timeline.length) {
    const parent = add(root, { kind: 'group', title: 'Timeline', body: title })
    const tracks = new Map(rows(p.mtl?.tracks).map((t) => [t.id, str(t.name)]))
    for (const c of timeline) {
      const id = c.assetKey || c.media_pool_key
      const src = sources.get(id)
      if (id && !src) missing++
      const pin = c.pin ?? c.project_in,
        pout = c.pout ?? c.project_out
      const part = id ? excerpt(src, c.sin ?? c.source_in, c.sout ?? c.source_out) : {}
      const label = tracks.get(c.trackId) || key(c.trackId)
      add(parent, {
        ...part,
        kind: 'clip',
        title: str(c.title) || str(c.label) || src?.meta.assetName || label || 'Timeline clip',
        body: str(c.text) || part.body || '',
        tags: labels(['Timeline', label]),
        meta: {
          ...part.meta,
          projectIn: pin,
          projectOut: pout,
          trackId: key(c.trackId),
          timelineClipId: key(c.id),
          storyCardId: key(c.storyCardId),
          missingSource: !!id && !src,
        },
      })
    }
  }
  if (result.cards.length === 1)
    throw Error('No media, Story rows or timeline clips found in this project.')
  if (hasPCM) result.warnings.push('Cached audio was left out. Keep the original media for playback.')
  if (skipped)
    result.warnings.push(skipped + ' invalid or duplicate source entries were skipped or repaired.')
  if (missing)
    result.warnings.push(
      missing + ' source links are incomplete. Check the original project before quoting.',
    )
  if (refsSkipped) result.warnings.push(refsSkipped + ' unsupported Story images were skipped.')
  return result
}

// Transcriber's Project command loads a complete document, not a merge patch.
// Export a new, offline Story draft. Include only selected, unchanged source
// excerpts. Never turn rewritten narration into an apparent source caption.
export function exportTranscriber(cards: Card[], title: string) {
  const media: Record<string, RecordLike> = {}
  const assets = new Map<string, string>()
  const cueIds = new Map<string, string>()
  const story: { id: string; label: string; cards: RecordLike[] }[] = []
  const headings = new Map(cards.filter((c) => c.kind === 'scene').map((c) => [c.id, c.title]))
  let previousScene: string | undefined
  let primary: Track | undefined
  function copyCues(assetKey: string, lines: Cue[], track: Track) {
    const result: string[] = []
    for (const line of lines) {
      const signature = JSON.stringify([assetKey, track, line.id, line.start, line.end, line.text])
      let id = cueIds.get(signature)
      if (!id) {
        id = 'cue_' + uid()
        cueIds.set(signature, id)
        media[assetKey][track === 'B' ? 'cuesB' : 'cues'].push({
          id: track === 'B' ? id + '_B' : id,
          ws: null,
          we: null,
          textOverride: line.text,
          startOverride: line.start,
          endOverride: line.end,
          speaker: str(line.speaker),
        })
      }
      result.push(id)
    }
    return result
  }
  function savedCues(input: unknown): Cue[] {
    return rows(input).filter((c) => valid(c.start, c.end) && !!str(c.text)) as Cue[]
  }
  for (const c of cards) {
    const m = c.meta?.app === 'Transcriber' ? c.meta : {}
    if (
      c.kind === 'group' ||
      c.kind === 'scene' ||
      c.kind === 'timeline' ||
      (c.kind === 'source' && m.sourceId)
    )
      continue
    if (!str(c.title) && !str(c.body)) continue
    const scene = c.parentId && (headings.has(c.parentId) || m.rowId) ? c.parentId : undefined
    if (!scene || previousScene !== scene) {
      story.push({ id: 'row_' + uid(), label: (scene && headings.get(scene)) || str(c.title), cards: [] })
      previousScene = scene
    }
    const row = story[story.length - 1]
    const basic = {
      id: 'card_' + uid(),
      title: str(c.title),
      body: str(c.body),
      notes: str(m.notes),
      speaker: str(c.speaker),
      col: m.col === 'audio' ? 'audio' : 'video',
      cueRefs: [] as string[],
      sourceCueRefs: [] as string[],
      bodyManual: true,
    }
    if (!str(m.sourceId) || !name(m.assetName) || !valid(c.start, c.end)) {
      const kind = ['caption', 'vo', 'sfx', 'music', 'generic', 'nat', 'audio'].includes(str(m.storyKind))
        ? str(m.storyKind)
        : 'generic'
      row.cards.push({
        ...basic,
        kind,
        label: str(m.label) || 'Main Shot',
        assetKey: null,
        sin: null,
        sout: null,
        notes: labels([basic.notes, c.translation]).join('\n'),
      })
      continue
    }
    const source = str(m.sourceId)
    let assetKey = assets.get(source)
    if (!assetKey) {
      assetKey = 'asset_' + uid()
      assets.set(source, assetKey)
      media[assetKey] = {
        type: 'local',
        name: name(m.assetName),
        url: null,
        offline: true,
        startTc: /^\d+:\d\d:\d\d[:;.]\d\d$/.test(str(m.sourceStartTC)) ? str(m.sourceStartTC) : undefined,
        duration: time(m.duration) ? m.duration : undefined,
        clips: [],
        words: [],
        cues: [],
        cuesB: [],
      }
    }
    const track: Track = m.track === 'B' ? 'B' : 'A'
    const a = savedCues(m.cues),
      b = savedCues(m.cuesB)
    const main = track === 'B' ? b : a,
      alternate = track === 'B' ? a : b
    const original = !!main.length && dialogue(main) === basic.body
    const refs = original ? copyCues(assetKey, main, track) : []
    const translated = original && !!alternate.length && dialogue(alternate) === str(c.translation)
    if (translated) copyCues(assetKey, alternate, track === 'A' ? 'B' : 'A')
    if (refs.length) primary ??= track
    const clipId = 'clip_' + uid()
    const shot = ['Main Shot', 'B-Roll', 'Studio', 'Interview', 'Archive'].includes(str(m.label))
      ? str(m.label)
      : 'Main Shot'
    media[assetKey].clips.push({
      id: clipId,
      in: c.start,
      out: c.end,
      label: basic.title,
      shot,
      notes: basic.notes,
    })
    row.cards.push({
      ...basic,
      kind: 'clip',
      label: shot,
      assetKey,
      sin: c.start,
      sout: c.end,
      rangeMode: 'manual',
      cueRefs: refs,
      sourceCueRefs: refs,
      cueTrack: track,
      libraryClipId: clipId,
      bodyManual: !original,
      notes: labels([basic.notes, translated ? '' : c.translation]).join('\n'),
    })
  }
  if (!story.length) throw Error('Select one or more clips, quotes or content cards for the Story draft.')
  for (const asset of Object.values(media)) {
    for (const lines of [asset.cues, asset.cuesB])
      lines.sort((a: RecordLike, b: RecordLike) => a.startOverride - b.startOverride)
  }
  const tracks = [
    ['V2', 'video', 'V2', 46],
    ['V1', 'video', 'V1', 46],
    ['A1', 'audio', 'A1 Sync', 38],
    ['A2', 'audio', 'A2 SFX', 32],
    ['A3', 'audio', 'A3 VO', 32],
    ['A4', 'audio', 'A4 Music', 32],
    ['SUB', 'subtitle', 'Subtitle', 26],
    ['OVL', 'overlay', 'Overlay', 26],
  ].map(([id, kind, name, height]) => ({ id, kind, name, height, locked: false, visible: true }))
  return {
    format: 'transcriber-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    project: {
      v: 1,
      media,
      activeAsset: Object.keys(media)[0] || null,
      rows: story,
      mtl: { tracks, clips: [], markers: [] },
      rules: { maxChars: 42, maxDur: 5.5, gapBreak: 0.7, targetCps: 17 },
      reviews: [],
      ui: {
        projectName: str(title) || 'BlankSpace Story',
        ws: 'story',
        track: primary || 'A',
        storyAudio: true,
      },
    },
  }
}
