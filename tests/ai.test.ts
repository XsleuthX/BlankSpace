import assert from 'node:assert/strict'
import test from 'node:test'
import { card } from '../src/model'
import { connectAI, currentAI, disconnectAI, listProviders, requestPlan, type Model } from '../src/ai'

const token = 'fake-browser-token-for-transport-tests'
const server = { base: 'https://planner.example/proxy/', token }
const model: Model = { id: 'openai', model: 'gpt-5.4-mini' }
const passed = { ok: true, provider: model.id, model: model.model }
const plan = { title: 'Notes', view: 'map', filters: [], outputs: [], notes: [] }
const originalFetch = globalThis.fetch

test.afterEach(() => {
  globalThis.fetch = originalFetch
  disconnectAI()
})

test('hosted transport rejects untrusted formats before sending credentials', async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    throw Error('Unexpected fetch')
  }
  for (const base of [
    'http://planner.example',
    'https://user:pass@planner.example',
    'https://planner.example/?token=x',
    'https://planner.example/#secret',
    'https://api.openai.com',
    'https://api.deepseek.com',
    '',
    'file:///local',
  ]) {
    await assert.rejects(listProviders({ base, token }))
  }
  for (const credential of ['sk-' + token, 'short', '', token + '\nextra']) {
    await assert.rejects(listProviders({ ...server, token: credential }))
  }
  await assert.rejects(requestPlan('Summary', []), /Settings/)
  assert.equal(calls, 0)
})

test('authentication stays in memory and a real request includes only bounded selected card text', async () => {
  const calls: any[] = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options })
    return Response.json(
      String(url).endsWith('/status')
        ? { providers: [model, { id: 'injected', model: 'x' }] }
        : String(url).endsWith('/test')
          ? passed
          : plan,
    )
  }
  assert.deepEqual(await listProviders(server), [model])
  assert.equal(await connectAI(server, model), 'OpenAI · gpt-5.4-mini')
  assert.deepEqual(currentAI(), { ...model, base: 'https://planner.example/proxy' })
  const sample = card({
    id: 'a',
    kind: 'quote',
    title: 'x'.repeat(520),
    body: 'y'.repeat(5010),
    media: 'private',
    url: 'https://private.example',
    meta: { other: 'private' },
    translation: 'private',
  })
  assert.deepEqual(await requestPlan('Summarise', [sample]), plan)
  assert.deepEqual(
    calls.map((c) => c.url),
    ['status', 'test', 'plan'].map((s) => 'https://planner.example/proxy/api/' + s),
  )
  for (const c of calls) {
    assert.equal(c.headers.Authorization, 'Bearer ' + token)
    assert.equal(c.redirect, 'error')
    assert.equal(c.credentials, 'omit')
    assert.equal(c.referrerPolicy, 'no-referrer')
    assert.equal(c.body?.includes(token) || false, false)
  }
  assert.deepEqual(JSON.parse(calls[1].body), { provider: 'openai' })
  assert.deepEqual(JSON.parse(calls[2].body), {
    provider: 'openai',
    prompt: 'Summarise',
    context: [{ id: 'a', kind: 'quote', title: 'x'.repeat(500), body: 'y'.repeat(5000) }],
  })
  await assert.rejects(requestPlan('Summarise', Array(101).fill(sample)))
  await assert.rejects(requestPlan('Summarise', Array(20).fill(sample)))
  await assert.rejects(requestPlan('x'.repeat(4001), []))
  await assert.rejects(requestPlan('Summarise', [card({ id: 'x'.repeat(201) })]))
  disconnectAI()
  assert.equal(currentAI(), undefined)
  await assert.rejects(requestPlan('Summarise', []))
  assert.equal(calls.length, 3)
})

test('failure, cancellation and unknown references never enable an untested model or apply a bad plan', async () => {
  globalThis.fetch = async () => Response.json({ error: 'denied' }, { status: 401 })
  await assert.rejects(connectAI(server, model), /token/)
  assert.equal(currentAI(), undefined)
  globalThis.fetch = async () => Response.json({ ...passed, model: 'unknown' })
  await assert.rejects(connectAI(server, model), /changed/)
  assert.equal(currentAI(), undefined)
  globalThis.fetch = async () => Response.json(passed)
  await assert.rejects(connectAI(server, model, AbortSignal.abort()), /cancelled/)
  assert.equal(currentAI(), undefined)
  await connectAI(server, model)
  globalThis.fetch = async () =>
    Response.json({ ...plan, notes: [{ title: 'Unsupported', body: 'Test', sourceIds: ['not-sent'] }] })
  await assert.rejects(requestPlan('Summary', []), /invalid/)
  globalThis.fetch = async () => Response.json({ ...plan, title: token })
  await assert.rejects(requestPlan('Summary', []), /Unexpected response/)
})

test('a connected tab can switch models without exposing or retyping the access token', async () => {
  const second: Model = { id: 'deepseek', model: 'deepseek-flash' }
  const calls: any[] = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options })
    if (String(url).endsWith('/status')) return Response.json({ providers: [model, second] })
    const alternate = JSON.parse(String(options?.body)).provider === second.id
    return Response.json(alternate ? { ok: true, provider: second.id, model: second.model } : passed)
  }
  await connectAI(server, model)
  assert.deepEqual(await listProviders(null), [model, second])
  assert.equal(await connectAI(null, second), 'DeepSeek · deepseek-flash')
  assert.equal(
    calls.every((c) => c.headers.Authorization === 'Bearer ' + token),
    true,
  )
  assert.equal(JSON.stringify(currentAI()).includes(token), false)
  disconnectAI()
  await assert.rejects(listProviders(null), /server/)
})

test('local requests use same-origin URLs without authorization', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location')
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { hostname: '127.0.0.1', protocol: 'http:' },
  })
  const calls: any[] = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options })
    return Response.json(
      String(url).endsWith('status')
        ? { providers: [model] }
        : String(url).endsWith('test')
          ? passed
          : plan,
    )
  }
  try {
    const local = { base: '', token: '' }
    assert.deepEqual(await listProviders(local), [model])
    await connectAI(local, model)
    assert.deepEqual(await requestPlan('Table', []), plan)
    assert.deepEqual(
      calls.map((c) => c.url),
      ['/api/status', '/api/test', '/api/plan'],
    )
    assert.ok(calls.every((c) => !c.headers.Authorization && c.referrerPolicy === 'same-origin'))
  } finally {
    if (original) Object.defineProperty(globalThis, 'location', original)
    else Reflect.deleteProperty(globalThis, 'location')
  }
})
