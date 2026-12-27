import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { validPlan } from '../src/workflow'

const { createHandler } = await import(new URL('../server.mjs', import.meta.url).href)
const local = { BLANKSPACE_BASE_URL: 'http://127.0.0.1:11434/v1/', BLANKSPACE_MODEL: 'local:small' }
const remote = { BLANKSPACE_API_KEY: 'placeholder-for-test-only' }
const note = { title: 'Sky', body: 'The sky is blue.', sourceIds: ['one'] }
const question = { title: 'Evidence', body: 'What can we verify?' }
const input = {
  prompt: 'Summarise the selected cards.',
  context: [{ id: 'one', kind: 'quote', title: 'Sky', body: 'The sky is blue.' }],
}
const plan = {
  title: 'Draft',
  view: 'map',
  filters: ['quote'],
  outputs: ['csv'],
  notes: [note, { ...question, parent: 0 }],
}
const answer = (content: unknown, finish_reason = 'stop') =>
  Response.json({ choices: [{ finish_reason, message: { content } }] })
const never = () => {
  throw Error('No provider calls expected')
}
type Mock = (url: string, init: any) => Response | Promise<Response>
type Request = {
  url?: string
  method?: string
  headers?: Record<string, string>
  raw?: string
  input?: unknown
}

// Exercise the complete HTTP handler without opening sockets or requesting any model.
async function invoke(env: Record<string, string>, send: Mock, options: Request = {}) {
  const body = options.raw ?? JSON.stringify(options.input ?? input)
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method: options.method || 'POST',
    url: options.url || '/api/plan',
    socket: { localPort: 4177 },
    headers: {
      host: '127.0.0.1:4177',
      origin: 'http://127.0.0.1:4177',
      'content-type': 'application/json',
      ...options.headers,
    },
  })
  const res = Object.assign(new EventEmitter(), {
    status: 0,
    data: undefined as any,
    headers: {} as Record<string, string>,
    writeHead(status: number, headers: Record<string, string>) {
      this.status = status
      this.headers = headers
    },
    end(payload?: string) {
      this.data = payload && JSON.parse(payload)
    },
  })
  await createHandler(env, send)(req, res)
  return res
}

test('status only exposes availability and model, with keyless access restricted to loopback', async () => {
  const status = { url: '/api/status', method: 'GET' }
  assert.deepEqual((await invoke({}, never, status)).data, { enabled: false, model: '', providers: [] })
  assert.deepEqual((await invoke(remote, never, status)).data, {
    enabled: true,
    model: 'deepseek-flash',
    providers: [{ id: 'deepseek', model: 'deepseek-flash' }],
  })
  assert.deepEqual((await invoke(local, never, status)).data, {
    enabled: true,
    model: 'local:small',
    providers: [{ id: 'ollama', model: 'local:small' }],
  })
  for (const base of [
    'http://other.test',
    'https://other.test',
    'http://localhost.test',
    'https://example.org/?key=x',
  ]) {
    const response = await invoke({ ...local, BLANKSPACE_BASE_URL: base }, never, status)
    assert.equal(response.data.enabled, false)
  }
  assert.equal((await invoke({}, never)).status, 503)
})

test('rejects requests from foreign origins and unexpected paths or methods', async () => {
  for (const headers of [
    { origin: 'null' },
    { origin: 'http://127.0.0.1:4000' },
    { 'sec-fetch-site': 'cross-site' },
    { host: 'outside.test:4177', origin: 'http://outside.test:4177' },
  ] as Record<string, string>[]) {
    const result = await invoke(local, never, { headers })
    assert.equal(result.status, 403)
    assert.equal(result.headers['Access-Control-Allow-Origin'], undefined)
  }
  for (const url of ['/server.mjs', '/.env', '/../package.json', '/api/anything']) {
    assert.equal((await invoke(local, never, { url, method: 'GET' })).status, 404)
  }
  assert.equal((await invoke(local, never, { method: 'OPTIONS' })).status, 405)
  assert.equal((await invoke(local, never, { headers: { 'content-type': 'text/plain' } })).status, 415)
})

test('request validation rejects malformed, excessive and non-editorial context', async () => {
  for (const invalid of [
    { prompt: ' ' },
    { ...input, target: 'other' },
    { ...input, context: null },
    { ...input, context: [...input.context, ...input.context] },
    { ...input, context: [{ ...input.context[0], media: 'bytes' }] },
    { ...input, context: [{ ...input.context[0], body: 'x'.repeat(5001) }] },
  ]) {
    assert.equal((await invoke(remote, never, { input: invalid })).status, 400)
  }
  assert.equal((await invoke(remote, never, { raw: '{bad' })).status, 400)
  assert.equal((await invoke(remote, never, { raw: 'x'.repeat(524289) })).status, 413)
})

test('DeepSeek defaults send only a text planning request, and fenced and structured responses work', async () => {
  let captured: any
  const response = await invoke(remote, (url, init) => {
    captured = { url, ...init }
    return answer('<think>hidden</think>\n```json\n' + JSON.stringify(plan) + '\n```')
  })
  assert.equal(captured.url, 'https://api.deepseek.com/chat/completions')
  assert.equal(captured.headers.Authorization, 'Bearer ' + remote.BLANKSPACE_API_KEY)
  assert.equal(captured.redirect, 'error')
  const body = JSON.parse(captured.body)
  assert.equal(body.response_format.type, 'json_object')
  assert.deepEqual(JSON.parse(body.messages[1].content), input)
  assert.equal(response.status, 200)
  assert.equal(validPlan(response.data), true)
  assert.deepEqual(response.data, plan)
  let request: any
  const alt = await invoke(local, (url, init) => {
    request = { url, ...init }
    return answer([{ type: 'text', text: JSON.stringify(plan) }])
  })
  assert.equal(request.url, 'http://127.0.0.1:11434/v1/chat/completions')
  assert.equal(request.headers.Authorization, undefined)
  assert.deepEqual(alt.data, plan)
})

test('no draft notes for a filter, export or negative request, while Chinese research questions are accepted', async () => {
  for (const prompt of [
    'Show me just the quotes',
    'Export my research to CSV',
    'Do not draft new notes',
    '导出为 CSV，不要生成笔记',
  ]) {
    const r = await invoke(local, () => answer(plan), { input: { ...input, prompt } })
    assert.equal(r.status, 200)
    assert.deepEqual(r.data.notes, [])
  }
  const cn = { title: '时间线', body: '什么时候开始？' }
  const result = await invoke(local, () => answer({ ...plan, filters: [], notes: [cn] }), {
    input: { prompt: '研究这个课题' },
  })
  assert.deepEqual(result.data.notes, [cn])
})

test('rejects invalid outputs, missing connections, unsourced claims and hidden operations', async () => {
  for (const invalid of [
    { ...plan, outputs: ['upload'] },
    { ...plan, filters: ['source'] },
    { ...plan, view: 'other' },
    { ...plan, notes: [{ ...note, parent: 0 }] },
    { ...plan, notes: [{ ...note, sourceIds: ['invented'] }] },
    { ...plan, notes: [{ ...note, sourceIds: [] }] },
    { ...plan, notes: [{ ...question, action: 'delete' }] },
    { ...plan, notes: [{ ...question, body: 'Unsupported claim. Why?' }] },
    { ...plan, run: true },
    { ...plan, title: remote.BLANKSPACE_API_KEY },
    { ...plan, notes: Array(31).fill(note) },
  ]) {
    const result = await invoke(remote, () => answer(invalid))
    assert.equal(result.status, 502)
    assert.deepEqual(Object.keys(result.data), ['error'])
    assert.doesNotMatch(result.data.error, /placeholder-for-test-only/)
  }
})

test('provider failures never expose upstream text or secrets', async () => {
  for (const send of [
    () => answer(' '),
    () => answer(plan, 'length'),
    () => new Response(remote.BLANKSPACE_API_KEY, { status: 401 }),
    () => {
      throw Error(remote.BLANKSPACE_API_KEY)
    },
    () => new Response('Bad upstream JSON'),
  ]) {
    const result = await invoke(remote, send)
    assert.equal(result.status, 502)
    assert.doesNotMatch(result.data.error, /placeholder-for-test-only/)
  }
})

const openai = { OPENAI_API_KEY: 'test-only-openai-credential' }
const access = 'example-access-token-used-only-in-unit-tests'
const hosted = {
  ...openai,
  BLANKSPACE_ALLOWED_ORIGIN: 'https://pages.example',
  BLANKSPACE_ACCESS_TOKEN: access,
}
const apiHeaders = {
  origin: hosted.BLANKSPACE_ALLOWED_ORIGIN,
  host: 'planner.example',
  authorization: 'Bearer ' + access,
  'x-forwarded-proto': 'https',
  'sec-fetch-site': 'cross-site',
}
const empty = { title: 'Board', view: 'canvas', filters: [], outputs: [], notes: [] }

test('OpenAI uses a fixed upstream with strict Chat Completions JSON schema and nullable roots', async () => {
  let request: any
  const reply = {
    ...plan,
    notes: [
      { ...note, parent: null },
      { ...question, parent: 0, sourceIds: [] },
    ],
  }
  const response = await invoke(
    { ...openai, ...local },
    (url, init) => {
      request = { url, ...init }
      return answer(JSON.stringify(reply))
    },
    { input: { ...input, provider: 'openai' } },
  )
  assert.equal(response.status, 200)
  assert.deepEqual(response.data.notes[0], note)
  assert.equal(request.url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(request.headers.Authorization, 'Bearer ' + openai.OPENAI_API_KEY)
  assert.equal(request.redirect, 'error')
  const body = JSON.parse(request.body)
  assert.equal(body.model, 'gpt-5.4-mini')
  assert.equal(body.store, false)
  assert.deepEqual(JSON.parse(body.messages[1].content), input)
  assert.equal(body.response_format.type, 'json_schema')
  const { strict, schema } = body.response_format.json_schema
  assert.equal(strict, true)
  for (const object of [schema, schema.properties.notes.items]) {
    assert.equal(object.additionalProperties, false)
    assert.deepEqual(object.required, Object.keys(object.properties))
  }
  assert.deepEqual(schema.properties.notes.items.properties.parent.type, ['integer', 'null'])
})

test('provider selection separates credentials and cannot inject an upstream destination', async () => {
  const env = { ...openai, ...remote, BLANKSPACE_OLLAMA_MODEL: 'local:small' }
  const status = await invoke(env, never, { method: 'GET', url: '/api/status' })
  assert.deepEqual(status.data.providers.map((p: any) => p.id).sort(), ['deepseek', 'ollama', 'openai'])
  assert.equal(status.data.model, 'deepseek-flash')
  assert.doesNotMatch(JSON.stringify(status.data), /credential|placeholder/)
  for (const provider of ['deepseek', 'openai', 'ollama']) {
    let request: any
    const r = await invoke(
      env,
      (url, init) => {
        request = { url, ...init }
        return answer(empty)
      },
      { input: { ...input, provider } },
    )
    assert.equal(r.status, 200)
    assert.equal(
      request.headers.Authorization,
      provider === 'ollama'
        ? undefined
        : 'Bearer ' + (provider === 'openai' ? openai.OPENAI_API_KEY : remote.BLANKSPACE_API_KEY),
    )
  }
  assert.equal(
    (await invoke(env, never, { input: { ...input, provider: 'https://other.test' } })).status,
    400,
  )
  const alternate = {
    ...openai,
    BLANKSPACE_BASE_URL: 'https://elsewhere.test/v1',
    BLANKSPACE_MODEL: 'alternative',
  }
  assert.equal(
    (await invoke(alternate, never, { input: { ...input, provider: 'compatible' } })).status,
    400,
  )
  assert.equal(
    (
      await invoke({ ...alternate, BLANKSPACE_API_KEY: openai.OPENAI_API_KEY }, never, {
        input: { ...input, provider: 'compatible' },
      })
    ).status,
    400,
  )
})

test('connection test accepts only provider choice, sends no board data and validates response', async () => {
  let payload: any
  const req = { url: '/api/test', input: { provider: 'openai' } }
  const r = await invoke(
    openai,
    (_, init) => {
      payload = JSON.parse(init.body)
      return answer(empty)
    },
    req,
  )
  assert.deepEqual(r.data, { ok: true, provider: 'openai', model: 'gpt-5.4-mini' })
  assert.deepEqual(JSON.parse(payload.messages[1].content).context, [])
  assert.doesNotMatch(payload.messages[1].content, /Sky|selected cards/)
  assert.equal((await invoke(openai, never, { url: req.url })).status, 400)
  assert.equal((await invoke(openai, () => answer('bad'), req)).status, 502)
})

test('hosted mode fails closed on incomplete configuration, unsafe origins and token reuse', () => {
  for (const env of [
    { BLANKSPACE_ALLOWED_ORIGIN: 'https://pages.example' },
    { BLANKSPACE_ACCESS_TOKEN: access },
    { ...hosted, BLANKSPACE_ALLOWED_ORIGIN: '*' },
    { ...hosted, BLANKSPACE_ALLOWED_ORIGIN: 'https://*.example' },
    { ...hosted, BLANKSPACE_ALLOWED_ORIGIN: 'http://pages.example' },
    { ...hosted, BLANKSPACE_ALLOWED_ORIGIN: 'https://pages.example/repository' },
    { ...hosted, BLANKSPACE_ACCESS_TOKEN: 'short' },
    { ...hosted, OPENAI_API_KEY: access },
    { ...hosted, BLANKSPACE_ACCESS_TOKEN: 'sk-' + access },
  ])
    assert.throws(() => createHandler(env, never), /Hosted mode/)
})

test('hosted preflight is limited to the exact origin, supported paths, headers and methods', async () => {
  const headers = {
    ...apiHeaders,
    authorization: '',
    'access-control-request-method': 'POST',
    'access-control-request-headers': 'Authorization, content-type',
  }
  const ok = await invoke(hosted, never, { method: 'OPTIONS', headers })
  assert.equal(ok.status, 204)
  assert.equal(ok.headers['Access-Control-Allow-Origin'], hosted.BLANKSPACE_ALLOWED_ORIGIN)
  assert.equal(ok.headers['Access-Control-Allow-Methods'], 'POST')
  assert.equal(ok.headers['Access-Control-Allow-Credentials'], undefined)
  for (const extra of [
    { origin: 'https://pages.example.evil.test' },
    { origin: 'null' },
    { 'access-control-request-method': 'DELETE' },
    { 'access-control-request-headers': 'X-Other' },
  ]) {
    const r = await invoke(hosted, never, { method: 'OPTIONS', headers: { ...headers, ...extra } })
    assert.equal(r.status, 403)
  }
  assert.equal((await invoke(hosted, never, { method: 'GET', url: '/', headers: apiHeaders })).status, 404)
})

test('every hosted route checks HTTPS, origin and bearer before any provider request', async () => {
  for (const url of ['/api/status', '/api/test', '/api/plan']) {
    const req = { url, method: url === '/api/status' ? 'GET' : 'POST' }
    for (const extra of [
      { origin: '' },
      { origin: 'https://evil.test' },
      { 'x-forwarded-proto': 'http' },
    ]) {
      const r = await invoke(hosted, never, { ...req, headers: { ...apiHeaders, ...extra } })
      assert.equal(r.status, 403)
      assert.equal(r.headers['Access-Control-Allow-Origin'], undefined)
    }
    for (const authorization of ['', 'Bearer ' + access.replace(/^e/, 'x')]) {
      const r = await invoke(hosted, never, { ...req, headers: { ...apiHeaders, authorization } })
      assert.equal(r.status, 401)
      assert.equal(r.headers['Access-Control-Allow-Origin'], hosted.BLANKSPACE_ALLOWED_ORIGIN)
    }
  }
  let shared: any
  const result = await invoke(
    hosted,
    (url, init) => {
      shared = { url, ...init }
      return answer(empty)
    },
    { headers: apiHeaders, input: { ...input, provider: 'openai' } },
  )
  assert.equal(result.status, 200)
  assert.equal(shared.headers.Authorization, 'Bearer ' + openai.OPENAI_API_KEY)
  assert.equal(JSON.stringify(shared).includes(access), false)
  assert.equal(JSON.stringify(result.data).includes(openai.OPENAI_API_KEY), false)
})
