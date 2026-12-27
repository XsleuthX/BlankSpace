import { card, uid, type Card, type ImportResult } from './model'

type Row = Record<string, any>
const record = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(record) : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const key = (v: unknown) => (typeof v === 'number' ? String(v) : str(v))
const dimension = (n: unknown) =>
  typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 16384 ? n : undefined

export function isFirstCut(raw: any): boolean {
  if (!record(raw) || !Array.isArray(raw.shots) || raw.meta?.app === 'shotlist-maker') return false
  return (
    Array.isArray(raw.scenes) ||
    raw.shots.some((s: unknown) => record(s) && ('prompt' in s || 'initDataURL' in s || 'media' in s))
  )
}

// Never forward a proxy address, an expiring credential, or a browser-local URL.
function shareableURL(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return
  try {
    const u = new URL(value)
    if (
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.port ||
      !u.hostname.includes('.') ||
      /(?:^|\.)(?:localhost|local|internal|lan)$|^[\d.]+$|^\[/i.test(u.hostname)
    )
      return
    return u.href
  } catch {
    return
  }
}

type Visual = { mediaType: 'image' | 'video'; media?: string; url?: string }
function visual(data: unknown, url?: unknown, kind?: unknown): Visual | undefined {
  if (
    typeof data === 'string' &&
    /^data:(image\/(?:jpe?g|png|gif|webp|avif)|video\/(?:mp4|webm));base64,[a-z0-9+/]+={0,2}$/i.test(data)
  ) {
    return { mediaType: /^data:video/i.test(data) ? 'video' : 'image', media: data }
  }
  const src = shareableURL(url)
  if (src) return { mediaType: kind === 'video' ? 'video' : 'image', url: src }
}

// V3 stores the displayed frame by asset ID. V2 stores uploads directly on the shot.
function shotVisual(shot: Row, assets: Map<string, Row>) {
  const m = shot.media || {}
  const input = key(m.inputAssetId),
    output = key(m.outputAssetId)
  const video = key(shot.video?.currentAssetId)
  const preferred = m.display === 'input' ? input : output
  const lookup = (id: string) => {
    const asset = assets.get(id)
    return asset && visual(asset.embeddedDataURL, asset.sourceUrl, asset.mediaKind)
  }
  const legacy = visual(shot.initDataURL) || visual(shot.localThumbDataURL)
  const hadFrame = Boolean(
    preferred || input || output || shot.image || shot.initDataURL || shot.localThumbDataURL,
  )
  for (const id of [preferred, output, input]) {
    const frame = id && lookup(id)
    if (frame) return { frame, id, fallback: !!preferred && id !== preferred, missing: false }
  }
  if (legacy) return { frame: legacy, id: '', fallback: !!preferred || !!shot.image, missing: false }
  const clip = video && lookup(video)
  if (clip) return { frame: clip, id: video, fallback: hadFrame, missing: false }
  return {
    frame: undefined,
    id: preferred || output || input || video,
    fallback: false,
    missing: hadFrame || !!video,
  }
}

export function importFirstCut(raw: any, filename: string): ImportResult {
  if (!isFirstCut(raw)) throw new Error('Choose a First Cut storyboard project JSON file.')
  const result: ImportResult = {
    source: 'First Cut',
    title: str(raw.title).trim() || filename.replace(/\.json$/i, '') || 'First Cut',
    cards: [],
    edges: [],
    warnings: [],
  }
  const scenes = rows(raw.scenes),
    shots = rows(raw.shots)
  const assets = new Map(rows(raw.assets).map((a) => [key(a.id), a]))
  const byId = new Map<string, Row>()
  for (const s of shots) if (key(s.id) && !byId.has(key(s.id))) byId.set(key(s.id), s)
  const placed = new Set<Row>()
  let sceneIndex = 0,
    missing = 0,
    fallback = 0,
    invalid = 0
  function addScene(scene: Row, members: Row[]) {
    sceneIndex++
    const sceneName = str(scene.name).trim() || 'Scene ' + sceneIndex
    const group = { sceneIndex, sceneName, sceneId: key(scene.id) }
    const parent = card({ kind: 'scene', title: sceneName, body: str(scene.desc), meta: group })
    result.cards.push(parent)
    members.forEach((s, i) => {
      const { frame, id, missing: unavailable, fallback: alternate } = shotVisual(s, assets)
      if (unavailable) missing++
      if (alternate) fallback++
      const meta: Row = { ...group, shotId: key(s.id), shotIndex: i + 1 }
      if (id) meta.mediaAssetId = id
      if (key(s.video?.currentAssetId)) meta.videoAssetId = key(s.video.currentAssetId)
      if (dimension(s.w)) meta.width = s.w
      if (dimension(s.h)) meta.height = s.h
      if (Number.isFinite(s.video?.duration) && s.video.duration > 0) meta.duration = s.video.duration
      if (['idle', 'queued', 'running', 'done', 'error', 'failed'].includes(s.status))
        meta.status = s.status
      const shot = card({
        kind: 'shot',
        title: str(s.title).trim() || 'Shot ' + String(i + 1).padStart(2, '0'),
        body: str(s.prompt),
        parentId: parent.id,
        meta,
        ...frame,
      })
      result.cards.push(shot)
      result.edges.push({ id: uid(), from: parent.id, to: shot.id })
    })
  }
  for (const scene of scenes) {
    const members: Row[] = []
    for (const id of Array.isArray(scene.shotIds) ? scene.shotIds : []) {
      const shot = byId.get(key(id))
      if (!shot || placed.has(shot)) {
        invalid++
        continue
      }
      members.push(shot)
      placed.add(shot)
    }
    addScene(scene, members)
  }
  const rest = shots.filter((s) => !placed.has(s))
  if (!scenes.length) addScene({ name: 'Scene 1' }, rest)
  else if (rest.length) {
    addScene({ name: 'Unassigned shots' }, rest)
    result.warnings.push('Shots without a scene were kept under “Unassigned shots”.')
  }
  if (invalid) result.warnings.push('Skipped repeated or missing shot references (' + invalid + ').')
  if (missing)
    result.warnings.push(
      'Media unavailable for ' +
        missing +
        ' shot(s). Reattach local files or export a portable First Cut project.',
    )
  if (fallback)
    result.warnings.push(
      'Used an alternate preview for ' + fallback + ' shot(s) with an unavailable frame.',
    )
  return result
}

type Scene = { id: string; name: string; desc: string; shotIds: string[]; collapsed: boolean }

// Produce a fresh project. First Cut's Load command replaces the active project.
// No credentials, local paths, runtime state, or automatic generation requests travel with it.
export function exportFirstCut(cards: Card[], title: string) {
  const shots: Row[] = [],
    assets: Row[] = [],
    scenes: Scene[] = []
  const headings = new Map(cards.filter((c) => c.kind === 'scene').map((c) => [c.id, c]))
  const byParent = new Map<string, Scene>()
  const name = title.trim() || 'Storyboard'
  function getScene(id: string, fallbackName: string) {
    let sc = byParent.get(id)
    if (!sc) {
      const parent = headings.get(id)
      sc = {
        id: 'sc_' + uid(),
        name: parent?.title || fallbackName || name,
        desc: parent?.body || '',
        shotIds: [],
        collapsed: false,
      }
      byParent.set(id, sc)
      scenes.push(sc)
    }
    return sc
  }
  let current = ''
  for (const c of cards) {
    if (c.kind === 'scene') {
      current = c.id
      getScene(current, 'Scene ' + (scenes.length + 1))
      continue
    }
    const parent = c.parentId && (headings.has(c.parentId) || c.kind === 'shot') ? c.parentId : current
    const scene = getScene(parent, str(c.meta?.sceneName))
    const id = 'c_' + uid(),
      n = String(shots.length + 1).padStart(2, '0')
    scene.shotIds.push(id)
    const frame = visual(c.media, c.mediaType === 'image' || c.kind === 'image' ? c.url : undefined)
    let inputAssetId: string | null = null
    if (frame?.mediaType === 'image') {
      inputAssetId = 'a_' + uid()
      assets.push({
        id: inputAssetId,
        shotId: id,
        name: c.title || 'Reference ' + n,
        type: 'uploaded',
        origin: 'upload',
        mediaKind: 'image',
        date: Date.now(),
        ...(frame.media ? { embeddedDataURL: frame.media } : { sourceUrl: frame.url }),
      })
    }
    const duration = c.meta?.duration
    shots.push({
      id,
      title: c.title || 'Shot ' + n,
      _titleAuto: !c.title,
      prompt: c.body || c.title,
      neg: '',
      w: dimension(c.meta?.width) || 1280,
      h: dimension(c.meta?.height) || 720,
      prefix: 'Storyboard_Shot_' + n,
      seed: 'random',
      steps: null,
      cfg: null,
      denoise: 1,
      status: 'idle',
      selected: false,
      progress: 0,
      task_mode: 'gen',
      gallery: [],
      galleryIndex: 0,
      history: [],
      media: { inputAssetId, outputAssetId: null, galleryAssetIds: [], display: 'input' },
      video: {
        currentAssetId: null,
        status: 'idle',
        mode: 'text-to-video',
        refAssetIds: [],
        refVideoUrls: [],
        history: [],
        duration: typeof duration === 'number' && duration > 0 && Number.isFinite(duration) ? duration : 5,
      },
    })
  }
  if (!scenes.length) getScene('', name)
  return {
    version: 3,
    title: name,
    saved_at: new Date().toISOString(),
    shots,
    scenes,
    currentSceneId: scenes[0].id,
    assets,
  }
}
