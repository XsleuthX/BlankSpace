import test from 'node:test'
import assert from 'node:assert/strict'
import {
  researchRequest,
  researchModels,
  type ResearchInput,
  type ResearchModel,
} from '../src/personal.mjs'
import { compareResearch, evidenceCounts, candidates } from '../src/researchTrials'
import { exampleResearch } from '../src/researchExample'
import { gather } from '../src/researchSearch'
import { requestResearch, connectPersonal, connectAI, currentAI, disconnectAI } from '../src/ai'
import { researchBoard } from '../src/researchBoard'

const key = 'local-fixture-not-a-key'
const creds = { id: 'openai' as const, model: 'gpt-5.4-mini', key }
const input: ResearchInput = {
  prompt: '碧山公园的改造如何影响防洪？请比较独立研究和官方资料。',
  context: 'Private',
  history: [
    { role: 'user', content: 'Earlier question' },
    { role: 'assistant', content: 'Earlier reply' },
  ],
  research: {
    web: true,
    board: true,
    visuals: [{ label: 'Photo', data: 'data:image/jpeg;base64,/9j/AAAA' }],
  },
}
const [park, pdf, image, video] = exampleResearch.links!
const original = Object.getOwnPropertyDescriptor(globalThis, 'location')
const realFetch = globalThis.fetch
function setup(local = false) {
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { protocol: local ? 'http:' : 'https:', hostname: local ? 'localhost' : 'app.test' },
  })
}
test.afterEach(() => {
  globalThis.fetch = realFetch
  disconnectAI()
  if (original) Object.defineProperty(globalThis, 'location', original)
  else Reflect.deleteProperty(globalThis, 'location')
})
function answer(url = park.url) {
  return Response.json({
    status: 'completed',
    output: [
      { type: 'web_search_call', status: 'completed' },
      {
        type: 'message',
        role: 'assistant',
        content: [
          {
            type: 'output_text',
            text: '🌳 Park',
            annotations: [{ type: 'url_citation', url, title: 'Source', end_index: 6 }],
          },
        ],
      },
    ],
  })
}
test('Both research presets send identical live-search material and constraints apart from model identifier', async () => {
  setup()
  const requests: any[] = []
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + key)
    assert.ok(!String(init?.body).includes(key))
    requests.push(JSON.parse(String(init?.body)))
    return answer()
  }
  await connectPersonal(creds)
  const results = await compareResearch(input, 'Page', new AbortController().signal)
  assert.equal(requests.length, 2)
  const [a, b] = requests
  assert.deepEqual([a.model, b.model], ['gpt-6.2-sol', 'gpt-6.3-astra'])
  assert.deepEqual({ ...a, model: b.model }, b)
  assert.equal(a.store, false)
  assert.equal(a.reasoning.effort, 'medium')
  assert.equal(a.max_output_tokens, 14000)
  assert.equal(a.tools[0].type, 'web_search')
  assert.equal(a.tool_choice, 'required')
  assert.equal(a.input.at(-1).content.at(-1).image_url, input.research.visuals[0].data)
  assert.match(a.instructions, /counterarguments/)
  for (const t of results) {
    assert.ok('turn' in t)
    assert.equal(t.turn.answer, '🌳 Park [W1]')
    assert.equal(t.turn.model, researchModels[t.model])
    assert.deepEqual(t.turn.sources, ['[V1] Photo'])
    assert.equal(researchBoard(t.turn).cards[0].meta?.model, t.turn.model)
    assert.ok(!JSON.stringify(t).includes(key))
  }
  assert.equal(currentAI()?.model, creds.model)
})
test('Selecting a research model leaves default chat settings intact and preserves model for additional format searches', async () => {
  setup()
  const calls: any[] = []
  globalThis.fetch = async (url, init) => {
    calls.push(JSON.parse(String(init?.body)))
    return answer([park, pdf, image, video][calls.length - 1]?.url)
  }
  await connectPersonal(creds)
  const res = await gather(
    input,
    ['PDF', 'Image', 'YouTube'],
    new AbortController().signal,
    () => {},
    (o, s) => requestResearch(o, s, 'gpt-6.3-astra'),
  )
  assert.equal(calls.length, 4)
  assert.equal(res.links.length, 4)
  assert.ok(calls.every((t) => t.model === 'gpt-6.3-astra'))
  assert.ok(calls.slice(1).every((t) => t.input.length === 1 && !JSON.stringify(t).includes('Private')))
  assert.equal(currentAI()?.model, creds.model)
})
test('No key, invalid override, offline comparison or leaked key causes no paid call', async () => {
  setup()
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return answer()
  }
  const sig = new AbortController().signal
  await assert.rejects(requestResearch(input, sig, candidates[0]))
  await connectPersonal(creds)
  await assert.rejects(requestResearch(input, sig, 'unapproved' as ResearchModel))
  await assert.rejects(
    compareResearch({ ...input, research: { ...input.research, web: false } }, 'Page', sig),
  )
  await assert.rejects(compareResearch({ ...input, prompt: key }, 'Page', sig), /Remove the API key/)
  assert.equal(calls, 0)
})
test('Partial account access retains one usable draft without silent fallback or leakage', async () => {
  setup()
  let calls = 0
  globalThis.fetch = async (url, init) => {
    calls++
    return String(init?.body).includes('gpt-6.3-astra')
      ? Response.json({ error: 'secret provider text' }, { status: 403 })
      : answer()
  }
  await connectPersonal(creds)
  const [sol, astra] = await compareResearch(input, 'Page', new AbortController().signal)
  assert.ok('turn' in sol)
  assert.ok('error' in astra && /access/.test(astra.error))
  assert.ok(!JSON.stringify(astra).includes('secret provider'))
  assert.equal(calls, 2)
})
test('Stop aborts both requests and publishes neither draft', async () => {
  setup()
  let stops = 0
  globalThis.fetch = async (url, init) =>
    new Promise<Response>((resolve, reject) =>
      init?.signal?.addEventListener('abort', () => {
        stops++
        reject(Error('abort'))
      }),
    )
  await connectPersonal(creds)
  const task = new AbortController()
  const pending = compareResearch(input, 'Page', task.signal)
  task.abort()
  await assert.rejects(pending, /abort|cancel/i)
  assert.equal(stops, 2)
})
test('Launcher receives the selected model in personal credentials. Managed connections cannot be overridden', async () => {
  setup(true)
  const requests: any[] = []
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('status')) return Response.json({ personal: true })
    if (String(url).endsWith('test'))
      return Response.json({ ok: true, provider: 'openai', model: creds.model })
    requests.push(JSON.parse(String(init?.body)))
    return Response.json({ answer: 'Park [W1]', links: [park] })
  }
  await connectPersonal(creds)
  await compareResearch(input, 'Page', new AbortController().signal)
  assert.deepEqual(
    requests.map((t) => t.personal.model),
    candidates,
  )
  assert.ok(requests.every((t) => !('model' in t.research)))
  setup()
  await connectAI(
    { base: 'https://api.example.org', token: 'test-connection-1234567890-abcdefghij' },
    { id: 'openai', model: creds.model },
  )
  await assert.rejects(requestResearch(input, undefined, candidates[1]), /personal/)
  assert.equal(requests.length, 2)
})
test('Compare counts use distinct cited sources, flag uncited topics, and do not infer factual support', () => {
  const counts = evidenceCounts(exampleResearch)
  assert.equal(counts.topics, 5)
  assert.equal(counts.hosts, 4)
  assert.equal(counts.urls, 4)
  assert.deepEqual(counts.uncited, ['Open questions'])
  assert.deepEqual(counts.formats, { Web: 1, Document: 0, PDF: 1, Image: 1, YouTube: 1 })
  const custom = evidenceCounts({
    ...exampleResearch,
    answer: '# X\n## A\nFact [W1] [W2]\n## B\n[W99]',
    links: [park, { ...park, url: park.url + '?utm_medium=test' }, video],
  })
  assert.equal(custom.urls, 1)
  assert.deepEqual(custom.uncited, ['B'])
})
test('Classic model still uses the original API settings', () => {
  const { payload } = researchRequest(creds, input)
  assert.equal(payload.max_output_tokens, 5400)
  assert.ok(!('reasoning' in payload))
})
