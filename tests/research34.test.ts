import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcile } from '../src/reconcile'
import { investigate } from '../src/researchAgent'
import { claimsFor, assess, pdfPage, productionCue } from '../src/editorial'
import { briefPrompt, suggestBrief } from '../src/researchBrief'
import { researchPlan } from '../src/researchBoard'
import { recordKey } from '../src/researchSources'
import type { Exchange } from '../src/conversation'
const h = '# Title\n## 00:00–01:00 First\n### Presenter\n'
const pdf = (suffix = '') => ({
  title: 'Overview',
  url: 'https://www.police.gov.sg/Report.pdf' + suffix,
})
test('same document is not enough for PDF page verification, and numeric charts get a pinned link', async () => {
  const links = [pdf('#page=1'), pdf()]
  const r = await reconcile(
    h + 'Transfers increased. [W1]',
    {
      1: {
        caption: 'Transfers',
        type: 'BAR',
        summary: 'An increase.',
        refs: [1],
        labels: ['Before', 'After'],
        values: [78.8, 80.8],
      },
    },
    links,
    async (name, _, ctx) => {
      if (name.startsWith('Recheck')) {
        assert.match(ctx, /#page=5/)
        assert.match(ctx, /#page=4/)
      }
      return 'Q1 | MATCH | PDF p. 5 says transfers increased [W2]\nQ2 | MATCH | PDF p. 4 values rose from 78.8 to 80.8 [W2]'
    },
    [],
    false,
  )
  assert.match(links[r.findings[0].refs[0] - 1].url, /#page=5$/)
  assert.match(links[r.frames[1].refs[0] - 1].url, /#page=4$/)
  assert.ok(r.findings.every((q) => q.previous && !q.pageIssue))
  assert.ok(!r.answer.includes('[W1]'))
})
test('unverified pages, ranges and ambiguous sources require review', () => {
  for (const reason of [
    'The source confirms it',
    'PDF pp. 2-3 supports the statement',
    'PDF p. 2 and PDF p. 3 confirm it',
    'PDF p. 2 confirms this [W2]',
  ]) {
    const [q] = assess(claimsFor(h + 'A claim. [W1]'), 'Q1 | MATCH | ' + reason + ' [W1]', [
      pdf('#page=2'),
      { title: 'Other', url: 'https://other.example.com' },
    ])
    assert.equal(q.status, 'Partial')
    assert.ok(q.pageIssue)
  }
  assert.equal(pdfPage('第5页'), 5)
  assert.equal(
    recordKey({ title: 'a', url: 'https://abs.org.sg/docs/report.pdf#page=2' }),
    recordKey({ title: 'a', url: 'https://www.abs.org.sg/docs/report.pdf' }),
  )
})
test('bullet timecodes and staged choices are local while data, guidance and graphics stay in the audit', async () => {
  const lines = [
    '- 00:57–01:00: Silent hold on the unfinished calendar.',
    '- 00:17–00:24: Invite viewers to choose between approving and rejecting.',
    'PROP | Show a fictional receipt.',
    'CUE | Freeze the frame.',
    'ASK | How would you explain this decision?',
    'CUE | Show 80.8% of reported cases.',
    'CUE | Show the bank confirmed reimbursement.',
    'CUE | Tell viewers to call their bank.',
    'CUE | Cut to black. [W1]',
  ]
  const q = claimsFor(h + 'A fact. [W1]\n### Picture\n' + lines.join('\n'), {}, [])
  assert.deepEqual(q.map(productionCue), [
    false,
    true,
    true,
    true,
    true,
    true,
    false,
    false,
    false,
    false,
  ])
  assert.equal(productionCue({ ...q[1], refs: [1] }), true)
  assert.equal(
    productionCue({ ...q[1], refs: [1], text: '00:22 Silent hold on the screen showing stolen money' }),
    false,
  )
  assert.equal(
    productionCue({ ...q[1], refs: [], text: 'ASK | How would you explain why the bank lost money?' }),
    false,
  )
  const report = await reconcile(
    h + 'A fact. [W1]\n### Picture\n' + lines.join('\n'),
    {},
    [pdf()],
    async (_, __, ctx) => {
      assert.doesNotMatch(ctx, /unfinished calendar|fictional receipt/)
      assert.match(ctx, /80.8%/)
      assert.match(ctx, /reimbursement/)
      return ''
    },
    [],
    false,
  )
  assert.equal(report.findings.filter((q) => q.local).length, 5)
  assert.doesNotMatch(report.answer, /CUE \||PROP \||ASK \|/)
})
test('revision refreshes every target and drops unrelated clips, single complete draft still receives final audit', async () => {
  const old = [
    { title: 'School campus', url: 'https://example.org/campus.jpg' },
    { title: 'School campus', url: 'https://youtu.be/11111111111' },
    pdf('#page=2'),
  ] as { title: string; url: string }[]
  old.push(
    { title: 'Other campus', url: 'https://example.org/field.jpg' },
    { title: 'School garden', url: 'https://youtu.be/22222222222' },
    { title: 'Gardens', url: 'https://other.example.org/gardens.pdf' },
  )
  const prior = {
    answer: h + 'School campus. [W1] [W2] [W3] [W4] [W5] [W6]',
    sources: [],
    question: 'School explainer',
    agent: {},
    links: old,
  } as unknown as Exchange
  const fresh = [
    { title: 'Transit', url: 'https://example.org/transit' },
    { title: 'Transit railway', url: 'https://example.org/train.jpg' },
  ]
  const input = {
    prompt: briefPrompt('Revise into a railway documentary.', suggestBrief('video')),
    history: [],
    context: '',
    research: { web: true, board: true, visuals: [] },
  }
  const data = await investigate(
    input,
    ['PDF', 'Image', 'YouTube'],
    new AbortController().signal,
    () => {},
    async (q) => {
      assert.ok(q.prompt.length < 4000)
      if (q.prompt.startsWith('Search')) {
        assert.match(q.context, /New railways/)
        return { answer: 'Railway [W2]\nSchool [W3]', links: [...fresh, old[1]] }
      }
      if (q.prompt.startsWith('Fact check'))
        return {
          answer: [...q.context.matchAll(/^(Q\d+) \|/gm)]
            .map((m) => m[1] + ' | MATCH | Railway network is open [W1]')
            .join('\n'),
          links: fresh,
        }
      if (q.research.web) return { answer: 'New railways [W1]', links: fresh }
      const n = q.context.match(/\[R(\d+)\] Web · example.org · Transit/)![1]
      return {
        answer:
          'EDIT | Keep the train.\n# New story\n' +
          [0, 1]
            .map(
              (i) =>
                '## 0' +
                i +
                ':00–0' +
                (i + 1) +
                ':00 Railway\n### Presenter\nThe railway opened. [R' +
                n +
                ']\n### Evidence\nA new train. [R' +
                n +
                ']\n### Picture\nCUE | Hold silently.\nFRAME | The railway opened. | VS | Doors | Closed | Open | [R' +
                n +
                ']',
            )
            .join('\n'),
        links: [],
      }
    },
    undefined,
    prior,
  )
  assert.equal(data.agent.requests, 7)
  assert.ok(data.agent.stages.some((s) => s.name.includes('Check script')))
  assert.ok(!data.agent.stages.some((s) => s.name === 'Editorial review'))
  assert.equal(data.agent.edition?.removed.length, 6)
  assert.ok(data.agent.edition?.media.some((m) => m.url === fresh[1].url))
  assert.ok(!data.agent.edition?.media.some((m) => m.url === old[1].url))
  assert.equal(data.agent.edition?.local, 2)
  const plan = researchPlan({ ...prior, ...data, revision: 2, page: 'P', model: 'model' })
  assert.ok(plan.pages[0].cards.some((c) => c.meta?.edition))
})
