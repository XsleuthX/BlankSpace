import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'include-licenses',
      apply: 'build',
      writeBundle(options) {
        const notices = readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8')
        appendFileSync(
          join(options.dir || 'dist', 'index.html'),
          '\n<!--\n' + notices.replaceAll('-->', '-- >') + '\n-->\n',
        )
      },
    },
  ],
  esbuild: { jsx: 'automatic' },
  build: { assetsInlineLimit: 10000000, chunkSizeWarningLimit: 3000 },
})
