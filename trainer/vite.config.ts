import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  plugins: [react(), {
    name: 'libpg-query-asset',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/libpg-query/wasm/libpg-query.js')) return
      // Emscripten uses document.currentScript, which is null for modules.
      // Let Vite track and fingerprint the local WASM asset instead.
      const lookup = 'locateFile("libpg-query.wasm")'
      if (!code.includes(lookup)) throw Error('Проверь загрузку libpg-query.wasm после обновления парсера.')
      return code.replace(lookup, 'new URL("./libpg-query.wasm", import.meta.url).href')
    },
  }],
  optimizeDeps: { exclude: ['@electric-sql/pglite', 'libpg-query'] },
  worker: { format: 'es' },
  // Copy only the named public files in scripts/stage-trainer.py. Vite's
  // default recursive copy would also publish stray profiles and .env files.
  build: { outDir: 'cmd/sql-learn/web/dist', emptyOutDir: true, assetsInlineLimit: 0, copyPublicDir: false },
})
