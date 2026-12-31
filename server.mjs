// Loopback by default. Hosted API mode requires an exact origin and a separate access token.
import { timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  chatRequest,
  deepSeekErrors,
  researchRequest,
  researchEndpoints,
  supportsVisuals,
  researchAnswer,
  validResearch,
  defaults,
  endpoints,
  instructions,
  readAnswer,
  validPersonal,
  validateBrowserPlan,
  wantsNotes,
} from './src/personal.mjs'

const indexFile = new URL('./dist/index.html', import.meta.url)
const kinds = [
  'note',
  'question',
  'claim',
  'task',
  'source',
  'image',
  'video',
  'audio',
  'pdf',
  'quote',
  'clip',
  'story',
  'scene',
  'shot',
  'reference',
  'group',
  'timeline',
]
const views = ['canvas', 'map', 'table', 'mood']
const outputs = ['firstcut', 'transcriber', 'csv']
const postRoutes = ['/api/plan', '/api/test', '/api/chat', '/api/research']
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const only = (v, keys) => isObject(v) && Object.keys(v).every((k) => keys.includes(k))
const text = (v, limit, blank = false) =>
  typeof v === 'string' && v.length <= limit && (blank || v.trim().length > 0)
class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
const invalidPlan = () =>
  new RequestError(
    502,
    'The model returned an invalid or unsourced plan. Try a smaller, more specific request.',
  )

const invalidReply = () =>
  new RequestError(502, 'The model did not return a usable reply. Try a shorter question.')
const containsSecret = (raw, secrets) =>
  secrets.some(
    (secret) =>
      secret &&
      secret.length >= 8 &&
      (raw.includes(secret) || raw.includes(JSON.stringify(secret).slice(1, -1))),
  )

function providerConfig(env) {
  const key = env.BLANKSPACE_API_KEY?.trim()
  try {
    const url = new URL(env.BLANKSPACE_BASE_URL?.trim() || 'https://api.deepseek.com')
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    const deepseek = url.hostname === 'api.deepseek.com'
    const model = env.BLANKSPACE_MODEL?.trim() || (deepseek ? defaults.deepseek : '')
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return
    if (
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      !model ||
      model.length > 160 ||
      /[\x00-\x1f\x7f]/.test(model) ||
      model === key ||
      (key?.length >= 8 && model.includes(key))
    )
      return
    let path = url.pathname.replace(/\/+$/, '')
    if (!path && (local || url.hostname === 'api.openai.com')) path = '/v1'
    if (!path.endsWith('/chat/completions')) path += '/chat/completions'
    url.pathname = path
    return { url, key, model, deepseek, local, enabled: local || !!key }
  } catch {
    return
  }
}

// Provider credentials are scoped to fixed endpoints. A personal request
// never inherits an environment key, custom base URL or fallback provider.
function official(id, key, model = defaults[id]) {
  return {
    id,
    url: new URL(endpoints[id]),
    key,
    model,
    openai: id === 'openai',
    anthropic: id === 'anthropic',
    deepseek: id === 'deepseek',
  }
}

function providersFor(env) {
  const providers = new Map()
  const openai = env.OPENAI_API_KEY?.trim()
  const claude = env.ANTHROPIC_API_KEY?.trim()
  const deepseek = env.DEEPSEEK_API_KEY?.trim()
  if (openai) providers.set('openai', official('openai', openai))
  if (claude && claude !== openai) {
    const model = env.ANTHROPIC_MODEL?.trim() || defaults.anthropic
    if (/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(model))
      providers.set('anthropic', official('anthropic', claude, model))
  }
  if (deepseek && deepseek !== openai && deepseek !== claude)
    providers.set('deepseek', official('deepseek', deepseek))

  const add = (config) => {
    if (
      !config?.enabled ||
      (config.key &&
        (config.key === openai || config.key === claude || (config.key === deepseek && !config.deepseek)))
    )
      return
    const id = config.deepseek ? 'deepseek' : config.local ? 'ollama' : 'compatible'
    providers.set(id, { ...config, id })
  }
  if (env.BLANKSPACE_OLLAMA_MODEL)
    add(
      providerConfig({
        BLANKSPACE_BASE_URL: 'http://127.0.0.1:11434/v1',
        BLANKSPACE_MODEL: env.BLANKSPACE_OLLAMA_MODEL,
      }),
    )
  const manual = providerConfig(env)
  add(manual)
  const secrets = [
    openai,
    claude,
    deepseek,
    env.BLANKSPACE_API_KEY?.trim(),
    env.BLANKSPACE_ACCESS_TOKEN?.trim(),
  ].filter(Boolean)
  for (const [id, config] of providers)
    if (
      /^sk-/i.test(config.model) ||
      secrets.includes(config.model) ||
      containsSecret(config.model, secrets)
    )
      providers.delete(id)
  const preferred =
    providers.get(manual?.deepseek ? 'deepseek' : manual?.local ? 'ollama' : 'compatible') ||
    providers.values().next().value
  return { providers, preferred, secrets }
}

// Only the local launcher's own origin may use a personal key. Proxying a
// hosted frontend to a loopback backend must never enable this capability.
function directLoopback(req) {
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    !Object.keys(req.headers).some((name) =>
      /^(?:forwarded$|x-forwarded-|x-real-ip$|via$|cf-connecting-ip$)/i.test(name),
    )
  )
}

function personalConfig(body, providers, secrets) {
  const { provider: id, personal } = body
  if (
    typeof id !== 'string' ||
    !['openai', 'anthropic', 'deepseek'].includes(id) ||
    !only(personal, ['key', 'model']) ||
    !validPersonal(id, personal) ||
    containsSecret(personal.model, [...secrets, personal.key]) ||
    (secrets.includes(personal.key) && providers.get(id)?.key !== personal.key)
  )
    throw new RequestError(400, 'Check the provider, personal API key and model name.')
  return official(id, personal.key, personal.model)
}

function hostedConfig(env) {
  if (env.BLANKSPACE_ALLOWED_ORIGIN === undefined && env.BLANKSPACE_ACCESS_TOKEN === undefined) return null
  const origin = env.BLANKSPACE_ALLOWED_ORIGIN?.trim()
  const token = env.BLANKSPACE_ACCESS_TOKEN?.trim()
  try {
    const u = new URL(origin)
    if (
      u.protocol === 'https:' &&
      origin === u.origin &&
      !origin.includes('*') &&
      token &&
      /^[A-Za-z0-9._~-]{32,256}$/.test(token) &&
      !/^sk-/i.test(token) &&
      ![env.OPENAI_API_KEY, env.ANTHROPIC_API_KEY, env.BLANKSPACE_API_KEY, env.DEEPSEEK_API_KEY].some(
        (key) => key?.trim() === token,
      )
    )
      return { origin, auth: Buffer.from('Bearer ' + token) }
  } catch {
    /* Do not print environment values. */
  }
  throw Error('Hosted mode requires an exact HTTPS origin and a separate 32–256 character access token.')
}

const planFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'blankspace_plan',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'view', 'filters', 'outputs', 'notes'],
      properties: {
        title: { type: 'string' },
        view: { type: 'string', enum: views },
        filters: { type: 'array', items: { type: 'string', enum: kinds } },
        outputs: { type: 'array', items: { type: 'string', enum: outputs } },
        notes: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['title', 'body', 'parent', 'sourceIds'],
            properties: {
              title: { type: 'string' },
              body: { type: 'string' },
              parent: { type: ['integer', 'null'] },
              sourceIds: { type: 'array', items: { type: 'string' } },
            },
          },
        },
      },
    },
  },
}

async function readJSON(stream, modelError, limit = 512 * 1024) {
  const chunks = []
  let bytes = 0
  if (!stream) throw modelError ? modelError() : new RequestError(400, 'Send a valid JSON request.')
  const source = modelError ? stream : stream.iterator({ destroyOnReturn: false })
  for await (const chunk of source) {
    bytes += chunk.length
    if (bytes > limit) {
      if (modelError) throw modelError()
      stream.resume()
      throw new RequestError(413, 'Reduce the number of cards or attachments.')
    }
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch {
    if (modelError) throw modelError()
    throw new RequestError(400, 'Send a valid JSON request.')
  }
}

function validateRequest(value) {
  if (!only(value, ['prompt', 'context', 'provider', 'personal']) || !text(value.prompt, 4000))
    throw new RequestError(400, 'Send a prompt of 1 to 4,000 characters and optional text context.')
  const { prompt, context = [] } = value
  if (!Array.isArray(context) || context.length > 100)
    throw new RequestError(400, 'Choose at most 100 cards.')
  const ids = new Set()
  let size = 0
  for (const c of context) {
    if (
      !only(c, ['id', 'title', 'body', 'kind']) ||
      !text(c.id, 200) ||
      ids.has(c.id) ||
      !text(c.title, 500, true) ||
      !text(c.body, 5000, true) ||
      !kinds.includes(c.kind)
    )
      throw new RequestError(
        400,
        'Invalid context. Each card needs a unique ID, a title, body text and a known kind.',
      )
    ids.add(c.id)
    size += c.title.length + c.body.length
  }
  if (size > 80000)
    throw new RequestError(413, 'Select shorter excerpts, up to 80,000 characters in total.')
  return { prompt, context }
}

function validateChat(body) {
  if (
    !only(body, ['provider', 'personal', 'prompt', 'history', 'context']) ||
    typeof body.provider !== 'string' ||
    !text(body.prompt, 4000) ||
    !text(body.context, 60000, true) ||
    !Array.isArray(body.history) ||
    body.history.length > 16
  )
    throw new RequestError(
      400,
      'Send a provider, a 1–4,000 character message, up to 16 previous messages and up to 60,000 characters of context.',
    )
  let length = 0
  for (const item of body.history) {
    if (
      !only(item, ['role', 'content']) ||
      !['user', 'assistant'].includes(item.role) ||
      !text(item.content, 24000)
    )
      throw new RequestError(400, 'History can contain only user and assistant text messages.')
    length += item.content.length
  }
  if (length > 24000) throw new RequestError(413, 'Use up to 24,000 characters of conversation history.')
  // Whitelist editorial material. Credentials never enter a model message.
  return { prompt: body.prompt, history: body.history, context: body.context }
}

function parseContent(data, anthropic) {
  let content
  if (anthropic) {
    if (
      data?.stop_reason !== 'end_turn' ||
      !Array.isArray(data.content) ||
      data.content.some((part) => part?.type !== 'text' || typeof part.text !== 'string')
    )
      throw invalidPlan()
    content = data.content.map((part) => part.text).join('')
  } else {
    const choice = data?.choices?.[0]
    const message = choice?.message
    if (
      !message ||
      message.refusal ||
      message.tool_calls?.length ||
      message.function_call ||
      (choice.finish_reason && choice.finish_reason !== 'stop')
    )
      throw invalidPlan()
    content = message.parsed ?? message.content
    if (isObject(content)) return content
    if (Array.isArray(content)) {
      if (content.some((c) => typeof c?.text !== 'string')) throw invalidPlan()
      content = content.map((c) => c.text).join('')
    }
  }
  if (typeof content !== 'string') throw invalidPlan()
  // Some local models prefix reasoning or wrap JSON in a code fence.
  let s = content.trim().replace(/^<think>[\s\S]*?<\/think>\s*/i, '')
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(s)
  if (fenced) s = fenced[1]
  try {
    return JSON.parse(s)
  } catch {
    throw invalidPlan()
  }
}

async function plan(config, input, send, signal) {
  const allowDraft = wantsNotes(input.prompt)
  const system =
    instructions(allowDraft) +
    (config.openai
      ? ' Include parent and sourceIds on every note. Use null for a root parent and [] for an open question without sources.'
      : '')
  const user = { role: 'user', content: JSON.stringify(input) }
  const headers = { 'Content-Type': 'application/json' }
  if (config.anthropic) {
    headers['x-api-key'] = config.key
    headers['anthropic-version'] = '2023-06-01'
  } else if (config.key) headers.Authorization = 'Bearer ' + config.key
  const payload = {
    model: config.model,
    stream: false,
    ...(config.anthropic
      ? { system, messages: [user], max_tokens: 6500 }
      : { messages: [{ role: 'system', content: system }, user] }),
    ...(config.openai ? { store: false, max_completion_tokens: 6500, response_format: planFormat } : {}),
    ...(config.deepseek
      ? { response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, max_tokens: 6000 }
      : {}),
  }
  const data = await requestProvider(config, { headers, payload }, send, signal, invalidPlan)
  try {
    return validateBrowserPlan(parseContent(data, config.anthropic), input.context, allowDraft)
  } catch {
    throw invalidPlan()
  }
}

function validateResearch(body) {
  const { research, ...rest } = body
  return { ...validateChat(rest), research }
}
async function investigate(config, input, send, signal) {
  const data = await requestProvider(
    { ...config, url: new URL(researchEndpoints[config.id]) },
    researchRequest(config, input),
    send,
    signal,
    invalidReply,
  )
  try {
    return researchAnswer(data, input.research.web, config.id)
  } catch (error) {
    if (config.id === 'deepseek' && deepSeekErrors.includes(error.message))
      throw new RequestError(422, error.message)
    throw new RequestError(422, 'Incomplete research or missing web citations.')
  }
}
async function chat(config, input, send, signal) {
  const data = await requestProvider(config, chatRequest(config, input), send, signal, invalidReply)
  try {
    const answer = readAnswer(config.id, data).trim()
    if (!answer) throw invalidReply()
    return { answer: answer.slice(0, 24000) }
  } catch {
    throw invalidReply()
  }
}

async function requestProvider(config, { headers, payload }, send, signal, invalidResponse) {
  try {
    const upstream = await send(config.url.href, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers,
      body: JSON.stringify(payload),
      signal,
    })
    if (!upstream.ok) {
      await upstream.body?.cancel()
      if (upstream.status === 429)
        throw new RequestError(429, 'The model is busy or rate limited. Try again later.')
      if ([401, 403].includes(upstream.status))
        throw new RequestError(502, 'The provider rejected authentication. Check the local API key.')
      throw new RequestError(
        502,
        'The provider rejected the request. Check the model, endpoint and context length.',
      )
    }
    return await readJSON(upstream.body, invalidResponse, payload.tools ? 2_000_000 : undefined)
  } catch (error) {
    if (error instanceof RequestError) throw error
    if (signal.aborted) throw new RequestError(504, 'Model request timed out or was cancelled.')
    throw new RequestError(502, 'Cannot reach the configured model. Check the local provider settings.')
  }
}

export function createHandler(env = process.env, send = globalThis.fetch) {
  const { providers, preferred, secrets } = providersFor(env)
  const hosted = hostedConfig(env)
  let pending = 0
  let recent = []
  return async (req, res) => {
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; connect-src 'self' blob: data:",
    }
    const json = (status, body) => {
      res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(body))
    }
    try {
      const host = req.headers.host,
        port = req.socket.localPort
      const origin = req.headers.origin,
        site = req.headers['sec-fetch-site']
      const suffix = port === 80 ? '' : ':' + port
      const path = req.url.split('?')[0]
      if (hosted) {
        // Run behind a TLS terminator that overwrites X-Forwarded-Proto. Serve only the API.
        if (!req.socket.encrypted && req.headers['x-forwarded-proto'] !== 'https')
          throw new RequestError(403, 'Hosted connections require HTTPS.')
        if (origin !== hosted.origin) throw new RequestError(403, 'Origin not authorised.')
        const method = path === '/api/status' ? 'GET' : postRoutes.includes(path) ? 'POST' : ''
        if (!method) throw new RequestError(404, 'Unknown route.')
        headers['Access-Control-Allow-Origin'] = hosted.origin
        headers.Vary = 'Origin'
        if (req.method === 'OPTIONS') {
          const requested = (req.headers['access-control-request-headers'] || '')
            .toLowerCase()
            .split(',')
            .map((h) => h.trim())
          if (
            req.headers['access-control-request-method'] !== method ||
            !requested.includes('authorization') ||
            requested.some((h) => !['authorization', 'content-type'].includes(h))
          )
            throw new RequestError(403, 'Invalid preflight request.')
          res.writeHead(204, {
            ...headers,
            'Access-Control-Allow-Methods': method,
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
            'Access-Control-Max-Age': '600',
          })
          return res.end()
        }
        const credential = Buffer.from(req.headers.authorization || '')
        if (credential.length !== hosted.auth.length || !timingSafeEqual(credential, hosted.auth))
          throw new RequestError(401, 'Invalid BlankSpace access token.')
      } else if (
        !['127.0.0.1' + suffix, 'localhost' + suffix].includes(host) ||
        (origin !== undefined && origin !== 'http://' + host) ||
        (site && !['none', 'same-origin'].includes(site))
      )
        throw new RequestError(403, 'Open BlankSpace from its local address.')
      if (path === '/' || path === '/index.html') {
        if (!['GET', 'HEAD'].includes(req.method)) throw new RequestError(405, 'Use GET.')
        const html = await readFile(indexFile).catch(() => {
          throw new RequestError(503, 'Build the app first with npm run build.')
        })
        res.writeHead(200, {
          ...headers,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': html.length,
        })
        res.end(req.method === 'HEAD' ? undefined : html)
        return
      }
      const personalAllowed = !hosted && directLoopback(req)
      if (path === '/api/status') {
        if (req.method !== 'GET') throw new RequestError(405, 'Use GET.')
        return json(200, {
          enabled: !!preferred,
          ...(personalAllowed ? { personal: true } : {}),
          model: preferred?.model || '',
          providers: Array.from(providers.values(), ({ id, model }) => ({ id, model })),
        })
      }
      if (!postRoutes.includes(path)) throw new RequestError(404, 'Unknown route.')
      if (req.method !== 'POST') throw new RequestError(405, 'Use POST.')
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        throw new RequestError(415, 'Use application/json.')
      const researching = path === '/api/research'
      const limit = researching ? 3 * 1024 * 1024 : 512 * 1024
      if (Number(req.headers['content-length']) > limit) throw new RequestError(413, 'Choose fewer cards.')
      const body = await readJSON(req, undefined, limit)
      const testing = path === '/api/test'
      const chatting = path === '/api/chat'
      const personal = isObject(body) && Object.hasOwn(body, 'personal')
      if (personal && (!personalAllowed || origin !== 'http://' + host))
        throw new RequestError(403, 'Personal keys require the direct local BlankSpace launcher.')
      if (!personal && !providers.size)
        throw new RequestError(503, 'Configure a model on the server first.')
      if (testing && !only(body, ['provider', 'personal']))
        throw new RequestError(400, 'Send only the provider and optional personal connection.')
      const config = personal
        ? personalConfig(body, providers, secrets)
        : body?.provider === undefined
          ? preferred
          : providers.get(body.provider)
      if (!config) throw new RequestError(400, 'Choose a configured provider.')
      // A fixed test exercises the model and response format with no board data.
      if (researching && (!Object.hasOwn(researchEndpoints,config.id) || !validResearch(body?.research) ||
        (body.research.visuals.length && !supportsVisuals(config.id,config.model))))
        throw new RequestError(400, 'Check the provider and attachments.')
      const input = researching
        ? validateResearch(body)
        : testing
          ? { prompt: 'Show my cards on the canvas. Leave all arrays empty.', context: [] }
          : chatting
            ? validateChat(body)
            : validateRequest(body)
      const protectedValues = personal ? [...secrets, config.key] : secrets
      if (containsSecret(JSON.stringify(input), protectedValues))
        throw new RequestError(400, 'Remove credentials from the supplied material before sending.')
      if (hosted) {
        const now = Date.now()
        recent = recent.filter((ts) => now - ts < 60000)
        if (recent.length >= 30)
          throw new RequestError(429, 'Please wait a minute before another model request.')
        recent.push(now)
      }
      if (pending >= 2) throw new RequestError(429, 'Wait for an active model request to finish.')
      const abort = new AbortController()
      res.once('close', () => abort.abort())
      pending++
      try {
        const result = await (researching ? investigate : chatting ? chat : plan)(
          config,
          input,
          send,
          AbortSignal.any([abort.signal, AbortSignal.timeout(researching ? 240000 : 90000)]),
        )
        if (containsSecret(JSON.stringify(result), protectedValues))
          throw chatting || researching ? invalidReply() : invalidPlan()
        if (!res.destroyed)
          json(200, testing ? { ok: true, provider: config.id, model: config.model } : result)
      } finally {
        pending--
      }
    } catch (error) {
      if (res.destroyed || res.headersSent) return
      if (error instanceof RequestError) json(error.status, { error: error.message })
      else json(500, { error: 'The local server could not process the request.' })
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4177)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('PORT must be an integer from 1 to 65535.')
  const hosted = hostedConfig(process.env)
  const server = createServer({ requestTimeout: 30000, headersTimeout: 10000 }, createHandler())
  server.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Port already in use. Choose another PORT.'
        : 'Unable to start the local server.',
    )
    process.exitCode = 1
  })
  server.listen(port, hosted ? '0.0.0.0' : '127.0.0.1', async () => {
    if (hosted) return console.log('BlankSpace API listening behind HTTPS proxy on port ' + port)
    const address = 'http://127.0.0.1:' + port + '/'
    console.log('BlankSpace running at ' + address)
    if (process.platform === 'win32' && process.argv.includes('--open')) {
      const { execFile } = await import('node:child_process')
      const clean = Object.fromEntries(
        Object.entries(process.env).filter(
          ([name]) => !/^(OPENAI_API_KEY|ANTHROPIC_.+|DEEPSEEK_API_KEY|BLANKSPACE_.+)$/i.test(name),
        ),
      )
      execFile('explorer.exe', [address], { windowsHide: true, env: clean }, () => {})
    }
  })
}
