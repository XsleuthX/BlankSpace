// Verify the exact files a branch-based GitHub Pages deployment will publish.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
const root = 'docs'
const origin = new URL('https://xsleuthx.github.io/BlankSpace/')
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const f = join(dir, entry.name)
    assert(!entry.isSymbolicLink(), 'No symlinks in Pages build')
    return entry.isDirectory() ? files(f) : [relative(root, f).replaceAll('\\', '/')]
  })
}
// Keep this allowlist independent of the client. A change in a provider destination
// needs a matching review here, even when the app still builds successfully.
const providerUrls = [
  'https://api.openai.com/v1/responses',
  'https://api.openai.com/v1/images/generations',
  'https://api.openai.com/v1/images/edits',
  'https://api.openai.com/v1/chat/completions',
  'https://api.anthropic.com/v1/messages',
  'https://api.deepseek.com/chat/completions',
  'https://api.deepseek.com/anthropic/v1/messages',
]
const found = new Set()
function verifyPublicText(source, file) {
  // Only complete JS string literals can declare the three fixed API routes.
  // Reject extra paths, query strings, lookalike domains and protocol changes.
  let remaining = source.replaceAll('\\/', '/')
  if (file.endsWith('.js')) {
    for (const url of providerUrls) {
      for (const quote of ['"', "'", String.fromCharCode(96)]) {
        const literal = quote + url + quote
        if (remaining.includes(literal)) {
          found.add(url)
          remaining = remaining.replaceAll(literal, '')
        }
      }
    }
  }
  assert(!/api\.(?:openai|anthropic|deepseek)\.com/i.test(remaining), 'Unexpected AI endpoint in ' + file)
  const forbidden = [
    /\bsk-[\w-]{16,}/i,
    /BEGIN (?:[A-Z]+ )*PRIVATE KEY/,
    /(?:OPENAI|ANTHROPIC|DEEPSEEK|BLANKSPACE)_API_KEY|BLANKSPACE_ACCESS_TOKEN/i,
    /\b(?:gh[pousr]_|github_pat_)[\w-]{20,}/,
    /\bBearer +[a-zA-Z0-9_.~-]{20,}/i,
  ]
  // Never print the matched text or a surrounding snippet in CI logs.
  assert(!forbidden.some((rule) => rule.test(source)), 'Check ' + file + ' for server credentials')
}
const tree = files(root)
const read = (file) => readFileSync(join(root, file), 'utf8')
assert(tree.includes('.nojekyll') && tree.includes('index.html'))
for (const file of tree) {
  assert(
    /^(?:\.nojekyll|index\.html|assets\/[\w.-]+\.(?:woff2|webp|js|css))$/.test(file),
    'Unexpected public file ' + file,
  )
  if (file !== '.nojekyll') assert(statSync(join(root, file)).size > 0)
  if (/\.(html|js|css)$/.test(file)) verifyPublicText(read(file), file)
}
assert(
  providerUrls.every((url) => found.has(url)),
  'Missing one or more personal-key provider routes',
)
function checkLink(path, from = 'index.html') {
  const target = new URL(path, new URL(from, origin))
  assert(target.href.startsWith(origin.href), 'Asset outside the project path ' + path)
  const file = target.pathname.slice(origin.pathname.length)
  assert(tree.includes(file), 'Missing ' + file)
  return file
}
const html = read('index.html')
const linked = [...html.matchAll(/<(?:link|script)\b[^>]*(?:src|href)="([^"]+)"/g)].map((m) =>
  checkLink(m[1]),
)
assert(linked.some((f) => f.endsWith('.js')) && linked.some((f) => f.endsWith('.css')))
for (const f of linked.filter((f) => f.endsWith('.css'))) {
  for (const m of read(f).matchAll(/url\(['"]?([^)"']+)/g))
    if (!m[1].startsWith('data:')) checkLink(m[1], f)
}
const scripts = linked
  .filter((f) => f.endsWith('.js'))
  .map(read)
  .join('')
const images = tree.filter((f) => f.endsWith('.webp'))
assert.equal(images.length, 4)
for (const f of images) assert(scripts.includes(f.split('/').pop()), 'Orphan image ' + f)
assert(html.includes(readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8').replaceAll('-->', '-- >')))
console.log(
  'Verified ' +
    tree.length +
    ' static files under ' +
    origin.pathname +
    ' including provider routes, scripts, styles, fonts and all demo frames.',
)
