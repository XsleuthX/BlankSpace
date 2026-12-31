import { web } from './model'
import type { Card, Plan } from './model'
import { validPlan } from './workflow'
import {
  chatRequest,
  deepSeekErrors,
  researchURL,
  researchEndpoints,
  supportsVisuals,
  researchModels,
  type ResearchModel,
  researchAnswer,
  researchRequest,
  validResearch,
  type ResearchInput,
  type ResearchAnswer,
  endpoints,
  planRequest,
  readAnswer,
  validPersonal,
  validateBrowserPlan,
  wantsNotes,
  type PersonalProvider,
  type ChatInput,
} from './personal.mjs'

export type Provider = PersonalProvider | 'ollama' | 'compatible'
export type Model = { id: Provider; model: string }
export type Server = { base: string; token: string }
export type Credentials = { id: PersonalProvider; key: string; model: string }
export type { ChatInput }
type Personal = Credentials & { personal: true; local: boolean; tested: boolean }
type Connection = Personal | (Server & Model & { personal?: false })
type Selection = Model & { base: string; personal?: boolean; local?: boolean; tested?: boolean }
type Route = 'local' | 'hosted' | 'direct'
export const providerNames = {
  openai: 'OpenAI',
  anthropic: 'Claude',
  deepseek: 'DeepSeek',
  ollama: 'Ollama',
  compatible: 'Compatible server',
}

// No credential is returned to the UI or included in project persistence.
// Switching models invalidates unpublished replies on the previous connection.
let active: Connection | undefined
const pending = new Set<AbortController>()
function activate(next?: Connection) {
  active = next
  for (const controller of pending) controller.abort()
  pending.clear()
}
export function currentAI(): Selection | undefined {
  if (!active) return
  const { id, model } = active
  return active.personal
    ? { id, model, base: '', personal: true, local: active.local, tested: active.tested }
    : { id, model, base: active.base }
}
export function disconnectAI() {
  activate()
}
export function localServerAvailable() {
  return (
    typeof location !== 'undefined' &&
    location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(location.hostname)
  )
}
export function personalRoute() {
  if (localServerAvailable()) return 'local'
  if (typeof location !== 'undefined' && ['https:', 'file:'].includes(location.protocol)) return 'direct'
  throw Error('Open BlankSpace using its local launcher, the downloaded HTML file or an HTTPS site.')
}

function validateServer({ base, token }: Server) {
  if (!base.trim()) {
    if (token || !localServerAvailable())
      throw Error('Run the BlankSpace launcher or enter a hosted HTTPS server address.')
    return { base: '', token: '' }
  }
  let url: URL
  try {
    url = new URL(base.trim())
  } catch {
    throw Error('Enter your BlankSpace server address, including https://.')
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/[a-zA-Z0-9._/-]*$/.test(url.pathname) ||
    /(^|\.)(openai\.com|anthropic\.com|deepseek\.com)$/.test(url.hostname)
  )
    throw Error('Use the HTTPS address of your BlankSpace server, without credentials or query parameters.')
  if (!/^[A-Za-z0-9._~-]{32,256}$/.test(token.trim()) || /^sk-/i.test(token.trim()))
    throw Error('Enter the separate BlankSpace access token. Never enter a provider API key here.')
  return { base: url.href.replace(/\/+$/, ''), token: token.trim() }
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw Error('Request cancelled.')
}
function checkSelection(selected: Connection, signal?: AbortSignal) {
  checkAbort(signal)
  if (selected !== active) throw Error('The AI connection changed. Try again.')
}
function transportError(status: number, route: Route, ownKey: boolean) {
  if (status === 401 || status === 403)
    return ownKey
      ? 'Check your API key and access to the selected model.'
      : 'Check the BlankSpace access token for this server.'
  if (status === 502)
    return 'The provider could not complete this request. Check key, model permissions and input size.'
  if (status === 504) return 'The model timed out. Try a narrower request.'
  if (status === 503) return 'Unavailable AI service. Check the server configuration or try again later.'
  if (status === 429) return 'The request limit was reached. Check your quota or try again later.'
  if (status === 413) return 'This request is too large. Use fewer cards or shorter messages.'
  if (status === 400 || status === 404 || status === 422)
    return ownKey
      ? 'Check the provider, model name and message length.'
      : 'Check your request and BlankSpace server version.'
  if (route === 'direct')
    return 'The provider could not complete the request. Check your model access or try again later.'
  return 'The AI server could not complete this request. Check the model and try again.'
}

async function sendJSON(
  url: string,
  headers: Record<string, string>,
  payload: object | undefined,
  route: Route,
  secret: string,
  ownKey: boolean,
  signal?: AbortSignal,
  timeoutMs = 97000,
) {
  const cancel = new AbortController()
  const stop = () => cancel.abort()
  checkAbort(signal)
  signal?.addEventListener('abort', stop, { once: true })
  pending.add(cancel)
  let timedOut = false
  const timeout = setTimeout(
    () => {
      timedOut = true
      stop()
    },
    payload ? timeoutMs : 12000,
  )
  let status = 0
  try {
    const response = await fetch(url, {
      method: payload ? 'POST' : 'GET',
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: cancel.signal,
      mode: route === 'local' ? 'same-origin' : 'cors',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: route === 'local' ? 'same-origin' : 'no-referrer',
    })
    if (route !== 'direct' && response.status === 422 && url.endsWith('/api/research')) {
      // Never echo upstream error bodies. Only known, constant client messages may surface.
      status = 422
      const error = (await response.json())?.error
      const index = deepSeekErrors.indexOf(error)
      if (index >= 0) status = -10 - index
      throw Error()
    }
    if (!response.ok) {
      status = response.status
      throw Error()
    }
    if (Number(response.headers?.get('Content-Length')) > 2_000_000) throw Error()
    const result = await response.json()
    checkAbort(cancel.signal)
    if (secret && JSON.stringify(result).includes(JSON.stringify(secret).slice(1, -1))) {
      status = -1
      throw Error()
    }
    return result
  } catch {
    if (cancel.signal.aborted)
      throw Error(timedOut ? 'Connection timed out. Try again.' : 'Request cancelled.')
    if (status <= -10) throw Error(deepSeekErrors[-10 - status])
    if (status === -1) throw Error('Unexpected response from the server.')
    if (status) throw Error(transportError(status, route, ownKey))
    // Never surface an exception or response body from a provider.
    throw Error(
      route === 'direct'
        ? 'Browser access failed. The provider or browser may block direct requests. Open Start-BlankSpace.cmd and connect there.'
        : route === 'hosted'
          ? 'Cannot reach the server. Check its HTTPS address and allowed origin.'
          : 'Cannot reach the local assistant. Open the project with Start-BlankSpace.cmd.',
    )
  } finally {
    clearTimeout(timeout)
    pending.delete(cancel)
    signal?.removeEventListener('abort', stop)
  }
}

async function api(
  target: Server,
  endpoint: 'status' | 'test' | 'plan' | 'chat' | 'research',
  payload?: object,
  signal?: AbortSignal,
) {
  const { base, token } = validateServer(target)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token && payload && JSON.stringify(payload).includes(token))
    throw Error('Remove the server token from the supplied material before sending.')
  if (token) headers.Authorization = 'Bearer ' + token
  if (payload) headers['Content-Type'] = 'application/json'
  return sendJSON(
    base + '/api/' + endpoint,
    headers,
    payload,
    base ? 'hosted' : 'local',
    token,
    false,
    signal,
    endpoint === 'research' ? 250000 : undefined,
  )
}

function resolveServer(server: Server | null): Server {
  if (server) return server
  if (!active || active.personal) throw Error('Choose a server first.')
  return active
}

export async function listProviders(server: Server | null, signal?: AbortSignal): Promise<Model[]> {
  const status = await api(resolveServer(server), 'status', undefined, signal)
  if (!Array.isArray(status?.providers)) throw Error('Update your BlankSpace server and try again.')
  return status.providers
    .filter(
      (p: any) =>
        p &&
        typeof p.id === 'string' &&
        Object.hasOwn(providerNames, p.id) &&
        typeof p.model === 'string' &&
        p.model.trim().length > 0 &&
        !/^sk-/i.test(p.model) &&
        p.model.length <= 160,
    )
    .map(({ id, model }: Model) => ({ id, model }))
}

// A failed or cancelled test leaves the previous selection untouched.
export async function connectAI(server: Server | null, choice: Model, signal?: AbortSignal) {
  const target = validateServer(resolveServer(server))
  const result = await api(target, 'test', { provider: choice.id }, signal)
  checkAbort(signal)
  if (result?.ok !== true || result.provider !== choice.id || result.model !== choice.model)
    throw Error('The model changed. Refresh the provider list and try again.')
  activate({ ...target, id: choice.id, model: choice.model })
  return providerNames[choice.id] + ' · ' + choice.model
}

async function checkLauncher(signal?: AbortSignal) {
  const status = await api({ base: '', token: '' }, 'status', undefined, signal)
  checkAbort(signal)
  if (status?.personal !== true)
    throw Error(
      'This server cannot accept personal keys. Use the updated launcher, standalone file or HTTPS app.',
    )
}

async function personalAnswer(
  connection: Personal,
  request:
    | { kind: 'chat'; input: ChatInput }
    | { kind: 'research'; input: ResearchInput }
    | {
        kind: 'plan'
        input: { prompt: string; context: Pick<Card, 'id' | 'title' | 'body' | 'kind'>[] }
      },
  signal?: AbortSignal,
) {
  const { id, key, model, local } = connection
  const { kind, input } = request
  if (JSON.stringify(input).includes(JSON.stringify(key).slice(1, -1)))
    throw Error('Remove the API key from the prompt, history or cards before sending.')
  checkAbort(signal)
  if (local !== (personalRoute() === 'local')) throw Error('Connection changed. Reconnect in Settings.')
  if (local) {
    // A personal key is never accepted by the configurable/remote server transport.
    const payload = { ...input, provider: id, personal: { key, model } }
    return sendJSON(
      '/api/' + kind,
      { 'Content-Type': 'application/json', Accept: 'application/json' },
      payload,
      'local',
      key,
      true,
      signal,
      kind === 'research' ? 250000 : undefined,
    )
  }
  const credentials = { id, key, model }
  if (request.kind === 'research') {
    const { headers, payload } = researchRequest(credentials, request.input, true)
    const data = await sendJSON(
      researchEndpoints[id],
      headers,
      payload,
      'direct',
      key,
      true,
      signal,
      240000,
    )
    return researchAnswer(data, request.input.research.web, id)
  }
  const { headers, payload } =
    request.kind === 'plan'
      ? planRequest(credentials, request.input)
      : chatRequest(credentials, request.input, true)
  const data = await sendJSON(endpoints[id], headers, payload, 'direct', key, true, signal)
  checkAbort(signal)
  try {
    const answer = readAnswer(id, data)
    if (answer.includes(key)) throw Error()
    if (request.kind === 'chat') return { answer }
    const clean = answer.trim().replace(/^<think>[\s\S]*?<\/think>\s*/i, '')
    const fence = /^\x60\x60\x60(?:json)?\s*([\s\S]+?)\s*\x60\x60\x60$/i.exec(clean)
    const result = validateBrowserPlan(
      JSON.parse(fence?.[1] || clean),
      request.input.context,
      wantsNotes(request.input.prompt),
    )
    if (JSON.stringify(result).includes(key)) throw Error()
    return result
  } catch {
    throw Error(
      kind === 'plan'
        ? 'The model returned an invalid or unsourced plan. Try a smaller request.'
        : 'No usable answer was returned. Check the model name and try again.',
    )
  }
}

function readChat(result: unknown) {
  const answer = (result as { answer?: unknown })?.answer
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 24000)
    throw Error('The model returned an empty or oversized answer. Try a shorter question.')
  return answer.trim()
}
const ping = { prompt: 'Reply only with OK.', context: '', history: [] }

// Connect stores the choice only for the current tab. Test is always an explicit,
// separate choice and cannot include a board title, card text or past replies.
export async function connectPersonal(
  creds: Credentials,
  test = false,
  signal?: AbortSignal,
  reuseKey = false,
) {
  checkAbort(signal)
  const { id } = creds
  const key =
      reuseKey && creds.key === '' && active?.personal && active.id === id ? active.key : creds.key.trim(),
    model = creds.model.trim()
  if (
    !Object.hasOwn(endpoints, id) ||
    !validPersonal(id, { key, model }) ||
    /^sk-/i.test(model) ||
    (key && model.includes(key))
  )
    throw Error('Check your API key, provider and model name. Enter the key only in the password field.')
  const local = personalRoute() === 'local'
  const next: Personal = { id, key, model, local, personal: true, tested: test }
  if (local) await checkLauncher(signal)
  if (test) readChat(await personalAnswer(next, { kind: 'chat', input: ping }, signal))
  checkAbort(signal)
  activate(next)
  return providerNames[id] + ' · ' + model
}
export async function testPersonal(signal?: AbortSignal) {
  const selected = active
  if (!selected?.personal) throw Error('Connect your API key first.')
  await requestChat(ping, signal)
  checkSelection(selected, signal)
  selected.tested = true
}

function chatContent(input: ChatInput) {
  const { prompt, context, history } = input
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000)
    throw Error('Use a message of 1 to 4,000 characters.')
  if (typeof context !== 'string' || context.length > 60000)
    throw Error('Choose less project text, up to 60,000 characters.')
  if (
    !Array.isArray(history) ||
    history.length > 16 ||
    history.some(
      (entry) =>
        !entry ||
        !['user', 'assistant'].includes(entry.role) ||
        typeof entry.content !== 'string' ||
        !entry.content.trim(),
    ) ||
    history.reduce((count, item) => count + item.content.length, 0) > 24000
  )
    throw Error('Use up to 16 recent messages totalling 24,000 characters.')
  return { prompt, context, history: history.map(({ role, content }) => ({ role, content })) }
}
export async function requestResearch(
  input: ResearchInput,
  signal?: AbortSignal,
  override?: ResearchModel,
): Promise<ResearchAnswer> {
  const selected = active
  if (!selected || !Object.hasOwn(researchEndpoints, selected.id) || !validResearch(input.research))
    throw Error('Connect a research provider and check the chosen visuals.')
  if (input.research.visuals.length && !supportsVisuals(selected.id, selected.model))
    throw Error('Choose DeepSeek Flash to attach visuals.')
  checkAbort(signal)
  if (
    override !== undefined &&
    (selected.id !== 'openai' || !selected.personal || !Object.hasOwn(researchModels, override))
  )
    throw Error('Research model selection requires a personal OpenAI connection.')
  const clean = { ...chatContent(input), research: input.research }
  let result
  try {
    result = selected.personal
      ? await personalAnswer(
          override ? { ...selected, model: override } : selected,
          { kind: 'research', input: clean },
          signal,
        )
      : await api(selected, 'research', { provider: selected.id, ...clean }, signal)
  } catch (e) {
    if (e instanceof Error && e.message.includes('Check the provider, model name'))
      throw Error('No complete research result. Check model support and try a narrower question.')
    throw e
  }
  checkSelection(selected, signal)
  const answer = readChat(result)
  const links = (result as ResearchAnswer)?.links
  if (
    !Array.isArray(links) ||
    links.length > 64 ||
    (!links.length && input.research.web) ||
    links.some((l) => typeof l?.title !== 'string' || typeof l?.url !== 'string' || !web(l.url))
  )
    throw Error('Missing or invalid source references.')
  return {
    answer,
    links: links.map(({ title, url }) => ({ title: title.slice(0, 220), url: web(url) })),
  }
}
export async function requestChat(
  input: ChatInput,
  signal?: AbortSignal,
  override?: ResearchModel,
): Promise<string> {
  const selected = active
  if (!selected) throw Error('Connect an AI provider in Settings first.')
  checkAbort(signal)
  if (
    override !== undefined &&
    (selected.id !== 'openai' || !selected.personal || !Object.hasOwn(researchModels, override))
  )
    throw Error('Invalid model selection')
  const clean = chatContent(input)
  const result = selected.personal
    ? await personalAnswer(
        override ? { ...selected, model: override } : selected,
        { kind: 'chat', input: clean },
        signal,
      )
    : await api(selected, 'chat', { provider: selected.id, ...clean }, signal)
  checkSelection(selected, signal)
  return readChat(result)
}

export async function requestPlan(prompt: string, context: Card[], signal?: AbortSignal): Promise<Plan> {
  const selected = active
  if (!selected) throw Error('Choose a provider in Settings first.')
  checkAbort(signal)
  if (!prompt.trim() || prompt.length > 4000) throw Error('Use a prompt of 1 to 4,000 characters.')
  if (context.some((c) => !c.id.trim() || c.id.length > 200)) throw Error('Check the selected card IDs.')
  if (context.length > 100) throw Error('Choose up to 100 cards.')
  const data = context.map((c) => ({
    id: c.id,
    kind: c.kind,
    title: c.title.slice(0, 500),
    body: c.body.slice(0, 5000),
  }))
  if (JSON.stringify(data).length > 77000)
    throw Error('Select fewer cards for this AI request (max 77,000 characters).')
  const result = selected.personal
    ? await personalAnswer(selected, { kind: 'plan', input: { prompt, context: data } }, signal)
    : await api(selected, 'plan', { provider: selected.id, prompt, context: data }, signal)
  checkSelection(selected, signal)
  const ids = new Set(data.map((c) => c.id))
  if (
    !validPlan(result) ||
    result.notes.some(
      (n) =>
        n.sourceIds !== undefined &&
        (!Array.isArray(n.sourceIds) || n.sourceIds.some((id) => !ids.has(id))),
    )
  )
    throw Error('The model returned an invalid plan or the connection changed. Try again.')
  return result
}

// Assembly uses a separate per-run model. The key never enters a board, window message or prompt.
export async function storyResponse(payload: object, signal: AbortSignal) {
  const selected = active
  if (!selected?.personal || selected.id !== 'openai')
    throw Error('Connect your OpenAI API key to analyse interviews.')
  const key = selected.key
  if (JSON.stringify(payload).includes(JSON.stringify(key).slice(1, -1)))
    throw Error('Remove the API key from your material first.')
  const data = await sendJSON(
    researchURL,
    { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    payload,
    'direct',
    key,
    true,
    signal,
    180000,
  )
  checkSelection(selected, signal)
  return data
}

export async function createPictures(
  prompt: string,
  size: string,
  quality: string,
  count: number,
  files: Blob[],
  signal: AbortSignal,
) {
  const selected = active
  if (!selected?.personal || selected.id !== 'openai') throw Error('Connect a personal OpenAI key first.')
  if (
    !prompt.trim() ||
    prompt.includes(selected.key) ||
    !['low', 'medium', 'high'].includes(quality) ||
    !['1024x1024', '1536x1024', '1024x1536', '1536x864', '864x1536'].includes(size) ||
    ![1, 2, 3].includes(count) ||
    files.length > 4
  )
    throw Error('Check the image settings and prompt.')
  const wire = { model: 'gpt-image-2.6-flare', prompt, size, quality, n: count, output_format: 'png' }
  const headers: Record<string, string> = { Authorization: 'Bearer ' + selected.key }
  const form = new FormData()
  if (files.length) {
    for (const [k, v] of Object.entries(wire)) form.set(k, String(v))
    files.forEach((f, i) => form.append('image[]', f, 'reference-' + i + '.' + f.type.split('/')[1]))
  } else headers['Content-Type'] = 'application/json'
  const response = await fetch(
    files.length
      ? 'https://api.openai.com/v1/images/edits'
      : 'https://api.openai.com/v1/images/generations',
    {
      method: 'POST',
      headers,
      body: files.length ? form : JSON.stringify(wire),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]),
    },
  )
  checkSelection(selected, signal)
  if (!response.ok)
    throw Error(
      'OpenAI image request failed (' +
        response.status +
        '). Check model access, content, quota and reference sizes.',
    )
  const data = (await response.json())?.data
  if (!Array.isArray(data) || !data.length) throw Error('No image returned.')
  return data.slice(0, count).map((row: any) => {
    if (
      typeof row.b64_json !== 'string' ||
      !row.b64_json.startsWith('iVBORw0KGgo') ||
      row.b64_json.length > 40000000
    )
      throw Error('Invalid PNG response.')
    return new Blob([Uint8Array.from(atob(row.b64_json), (v) => v.charCodeAt(0))], { type: 'image/png' })
  })
}
