import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
export default defineConfig(({ mode }) => {
  const pages = mode === 'pages'
  return {
    base: './',
    plugins: [
      !pages && viteSingleFile(),
      {
        name: 'include-licenses',
        apply: 'build',
        writeBundle(options) {
          if (pages) writeFileSync(join(options.dir || 'docs', '.nojekyll'), '')
          const notices = readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8')
          appendFileSync(
            join(options.dir || 'dist', 'index.html'),
            '\n<!--\n' + notices.replaceAll('-->', '-- >') + '\n-->\n',
          )
        },
      },
    ],
    esbuild: { jsx: 'automatic' },
    build: {
      outDir: pages ? 'docs' : 'dist',
      assetsInlineLimit: pages ? 0 : 10000000,
      chunkSizeWarningLimit: 3000,
    },
  }
})
