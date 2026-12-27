import type { Card, Plan } from './model'
import { validPlan } from './workflow'

export type Provider = 'openai' | 'deepseek' | 'ollama' | 'compatible'
export type Model = { id: Provider; model: string }
export type Server = { base: string; token: string }
type Connection = Server & Model
export const providerNames = {
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  ollama: 'Ollama',
  compatible: 'Compatible server',
}

// Keep the credential out of all persistent state, board data and UI status.
let active: Connection | undefined
export function currentAI() {
  if (active) return { id: active.id, model: active.model, base: active.base }
}
export function disconnectAI() {
  active = undefined
}
export function localServerAvailable() {
  return (
    typeof location !== 'undefined' &&
    location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(location.hostname)
  )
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
    /(^|\.)(openai\.com|deepseek\.com)$/.test(url.hostname)
  )
    throw Error('Use the HTTPS address of your BlankSpace server, without credentials or query parameters.')
  if (!/^[A-Za-z0-9._~-]{32,256}$/.test(token.trim()) || /^sk-/i.test(token.trim()))
    throw Error('Enter the separate BlankSpace access token. Never enter a provider API key here.')
  return { base: url.href.replace(/\/+$/, ''), token: token.trim() }
}

async function api(
  target: Server,
  endpoint: 'status' | 'test' | 'plan',
  payload?: object,
  signal?: AbortSignal,
) {
  const { base, token } = validateServer(target)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (payload) headers['Content-Type'] = 'application/json'
  const cancel = new AbortController()
  const stop = () => cancel.abort()
  if (signal?.aborted) throw Error('Request cancelled.')
  signal?.addEventListener('abort', stop, { once: true })
  const timeout = setTimeout(stop, endpoint === 'status' ? 12000 : 97000)
  let response: Response, result: any
  try {
    response = await fetch(base + '/api/' + endpoint, {
      method: payload ? 'POST' : 'GET',
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: cancel.signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: base ? 'no-referrer' : 'same-origin',
    })
    result = await response.json()
  } catch {
    if (cancel.signal.aborted)
      throw Error(signal?.aborted ? 'Request cancelled.' : 'Connection timed out. Try again.')
    throw Error(
      base
        ? 'Cannot reach the server. Check its HTTPS address and allowed origin.'
        : 'Cannot reach the local planner. Open the app with Start-with-OpenAI.cmd or another launcher.',
    )
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', stop)
  }
  if (token && JSON.stringify(result).includes(token)) throw Error('Unexpected response from the server.')
  if (!response.ok) {
    if (response.status === 401) throw Error('Check the BlankSpace access token for this server.')
    throw Error(
      typeof result?.error === 'string' && result.error.length < 240
        ? result.error
        : 'The server could not complete the request.',
    )
  }
  return result
}

function resolveServer(server: Server | null): Server {
  if (server) return server
  if (!active) throw Error('Choose a server first.')
  return active
}

export async function listProviders(server: Server | null, signal?: AbortSignal): Promise<Model[]> {
  const status = await api(resolveServer(server), 'status', undefined, signal)
  if (!Array.isArray(status?.providers)) throw Error('This server needs the BlankSpace 2.1 update.')
  return status.providers
    .filter(
      (p: any) =>
        p &&
        typeof p.id === 'string' &&
        Object.hasOwn(providerNames, p.id) &&
        typeof p.model === 'string' &&
        p.model.length > 0 &&
        p.model.length <= 160,
    )
    .map(({ id, model }: Model) => ({ id, model }))
}

// A failed or cancelled test leaves the previous selection untouched.
export async function connectAI(server: Server | null, choice: Model, signal?: AbortSignal) {
  const target = validateServer(resolveServer(server))
  const result = await api(target, 'test', { provider: choice.id }, signal)
  if (
    signal?.aborted ||
    result?.ok !== true ||
    result.provider !== choice.id ||
    result.model !== choice.model
  )
    throw Error('The model changed. Refresh the provider list and try again.')
  active = { ...target, id: choice.id, model: choice.model }
  return providerNames[choice.id] + ' · ' + choice.model
}

export async function requestPlan(prompt: string, context: Card[]): Promise<Plan> {
  const selected = active
  if (!selected) throw Error('Choose and test a provider in Settings first.')
  if (!prompt.trim() || prompt.length > 4000) throw Error('Use a prompt of 1 to 4,000 characters.')
  if (context.some((c) => c.id.length > 200)) throw Error('One card ID exceeds the model input limit.')
  if (context.length > 100) throw Error('Choose up to 100 cards.')
  const data = context.map((c) => ({
    id: c.id,
    kind: c.kind,
    title: c.title.slice(0, 500),
    body: c.body.slice(0, 5000),
  }))
  if (JSON.stringify(data).length > 77000)
    throw Error('Select fewer cards for this AI request (max 77,000 characters).')
  const result = await api(selected, 'plan', { provider: selected.id, prompt, context: data })
  const ids = new Set(data.map((c) => c.id))
  if (
    active !== selected ||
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
