import path from 'node:path'
import { defineConfig } from 'vite'

const src = path.resolve(import.meta.dirname, '../src')
export default defineConfig({
  root: import.meta.dirname,
  base: './', // works from any folder, including GitHub Pages
  resolve: { alias: { curswarm: path.join(src, 'index.ts') } },
  server: { fs: { allow: [path.resolve(import.meta.dirname, '..')] } },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', cssMinify: 'esbuild' }, // the default minifier writes a font width in % into `font`, which browsers reject
})
