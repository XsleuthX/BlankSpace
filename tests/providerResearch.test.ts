import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseProject } from '../src/projectFile'
import { connectPersonal, disconnectAI, requestResearch } from '../src/ai'
import { researchRequest, researchAnswer, type ResearchInput } from '../src/personal.mjs'

const input: ResearchInput = {
  prompt: 'Compare this image to the report',
  context: '[S1] Field notes',
  history: [],
  research: {
    web: true,
    board: true,
    visuals: [{ label: 'Diagram', data: 'data:image/jpeg;base64,/9j/AAAA' }],
  },
}
const url = 'https://example.org/study'
const results = {
  type: 'web_search_tool_result',
  content: [{ type: 'web_search_result', url, title: 'Report' }],
}
const paragraph = {
  type: 'text',
  text: 'A finding.',
  citations: [{ type: 'web_search_result_location', url }],
}
const complete = (...content: unknown[]) => ({ content, stop_reason: 'end_turn' })
const key = 'fixture-only-credential'

test('Singapore Story Edit 02 imports as a self-contained project with six scenes', () => {
  const data = JSON.parse(readFileSync(new URL('../src/singaporeStory.json', import.meta.url), 'utf8'))
  const project = parseProject(data)!
  assert.equal(project.pages.length, 1)
  const { cards, edges } = project.pages[0].board
  assert.equal(cards.length, 73)
  assert.equal(edges.length, 64)
  assert.equal(cards.filter((c) => c.meta?.researchScene && c.meta?.clock).length, 6)
  const ids = new Set(cards.map((c) => c.id))
  assert.equal(ids.size, 73)
  assert.ok(edges.every((e) => ids.has(e.from) && ids.has(e.to)))
})

for (const id of ['anthropic', 'deepseek'] as const) {
  const model = id === 'deepseek' ? 'deepseek-flash' : 'claude-sonnet-5-6'
  const config = { id, model, key }
  test(id + ' direct research sends only reviewed images, board prompt and provider search tool', () => {
    const { headers, payload } = researchRequest(config, input, true)
    assert.equal(headers['x-api-key'], key)
    assert.equal(
      headers['anthropic-dangerous-direct-browser-access'],
      id === 'anthropic' ? 'true' : undefined,
    )
    assert.equal(payload.model, model)
    assert.ok(!JSON.stringify(payload).includes(key))
    assert.match(String(payload.system), /structured board/)
    assert.deepEqual(
      payload.tools,
      id === 'deepseek'
        ? [{ type: 'deepseek_web_search', name: 'deepseek_web_search' }]
        : [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }],
    )
    const [message] = payload.messages as any[]
    assert.deepEqual(message.content[2], {
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/AAAA' },
    })
    const offline = researchRequest(config, {
      ...input,
      research: { board: true, web: false, visuals: [] },
    })
    assert.equal(offline.payload.tools, undefined)
    assert.ok(!JSON.stringify(offline.payload).includes('/9j/'))
    assert.deepEqual(researchAnswer(complete({ type: 'text', text: 'Local board' }), false, id), {
      answer: 'Local board',
      links: [],
    })
  })
  test(id + ' maps only cited search results, neutralises split markers and deduplicates sources', () => {
    const reply = complete(
      results,
      { type: 'text', text: 'Fake [W' },
      { type: 'text', text: '1]. ' },
      paragraph,
      { ...paragraph, text: ' Also.' },
    )
    assert.deepEqual(researchAnswer(reply, true, id), {
      answer: 'Fake (W1). A finding. [W1] Also. [W1]',
      links: [{ title: 'Report', url }],
    })
  })
  test(id + ' fails closed on uncited, interrupted and failed searches', () => {
    for (const reply of [
      complete(paragraph),
      complete(results, { ...paragraph, citations: null }),
      complete(results, {
        ...paragraph,
        citations: [{ type: 'web_search_result_location', url: 'https://other.example/' }],
      }),
      { ...complete(results, paragraph), stop_reason: 'pause_turn' },
      { ...complete(results, paragraph), stop_reason: 'max_tokens' },
      complete({ ...results, content: { type: 'web_search_tool_result_error' } }, paragraph),
    ]) {
      assert.throws(() => researchAnswer(reply, true, id))
    }
  })
}
test('DeepSeek Pro allows basic web search but blocks image placeholders', () => {
  const config = { id: 'deepseek' as const, key, model: 'deepseek-v4-pro' }
  assert.throws(() => researchRequest(config, input), /Flash/)
  const { payload } = researchRequest(config, { ...input, research: { ...input.research, visuals: [] } })
  assert.deepEqual(payload.tools, [{ name: 'web_search', type: 'web_search_20250305', max_uses: 4 }])
  const link = (address: string) =>
    complete(results, { type: 'text', text: 'See [study](' + address + ')' })
  assert.equal(researchAnswer(link(url), true, 'deepseek').answer, 'See study [W1]')
  assert.throws(() => researchAnswer(link(url + '2'), true, 'deepseek'))
})

test('Model switches reuse only the same provider key by explicit choice and reject OpenAI overrides', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location')
  const fetch = globalThis.fetch
  try {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: { protocol: 'https:', hostname: 'app.test' },
    })
    const config = { id: 'deepseek' as const, key: '', model: 'deepseek-flash' }
    await connectPersonal({ ...config, model: 'deepseek-v4-pro', key })
    await assert.rejects(connectPersonal(config))
    await assert.rejects(connectPersonal({ ...config, id: 'anthropic' }, false, undefined, true))
    await connectPersonal(config, false, undefined, true)
    let calls = 0
    globalThis.fetch = async (route, init) => {
      calls++
      assert.equal(String(route), 'https://api.deepseek.com/anthropic/v1/messages')
      assert.equal(new Headers(init?.headers).get('x-api-key'), key)
      assert.equal(JSON.parse(String(init?.body)).model, config.model)
      return Response.json(complete(results, paragraph))
    }
    await assert.rejects(requestResearch(input, undefined, 'gpt-6.2-sol'), /OpenAI/)
    assert.equal((await requestResearch(input)).links[0].url, url)
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = fetch
    disconnectAI()
    if (original) Object.defineProperty(globalThis, 'location', original)
    else Reflect.deleteProperty(globalThis, 'location')
  }
})
