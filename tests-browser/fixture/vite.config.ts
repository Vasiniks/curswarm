import path from 'node:path'
import { defineConfig } from 'vite'
const root = path.resolve(import.meta.dirname, '../..')
export default defineConfig({
  optimizeDeps: { entries: ['react.ts'] },
  server: { fs: { allow: [root] } },
  plugins: [{ name: 'root', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('/@fs/__ROOT__', '/@fs' + root) } }],
})
