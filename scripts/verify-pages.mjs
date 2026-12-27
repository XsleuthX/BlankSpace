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
const tree = files(root)
const read = (file) => readFileSync(join(root, file), 'utf8')
assert(tree.includes('.nojekyll') && tree.includes('index.html'))
for (const file of tree) {
  assert(
    /^(?:\.nojekyll|index\.html|assets\/[\w.-]+\.(?:woff2|webp|js|css))$/.test(file),
    'Unexpected public file ' + file,
  )
  if (file !== '.nojekyll') assert(statSync(join(root, file)).size > 0)
  if (/\.(html|js|css)$/.test(file)) {
    const s = read(file)
    assert(
      !/\bsk-(?:proj-)?[\w-]{25,}|BEGIN PRIVATE KEY|OPENAI_API_KEY|BLANKSPACE_ACCESS_TOKEN|https:\/\/api.openai.com\//.test(
        s,
      ),
      'Check the frontend build for server-only data',
    )
  }
}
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
    ' including scripts, styles, fonts and all demo frames.',
)
