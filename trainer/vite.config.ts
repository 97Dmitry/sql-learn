import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  // Copy only the named public files in scripts/stage-trainer.py. Vite's
  // default recursive copy would also publish stray profiles and .env files.
  build: { outDir: 'cmd/sql-learn/web/dist', emptyOutDir: true, assetsInlineLimit: 0, copyPublicDir: false },
})
