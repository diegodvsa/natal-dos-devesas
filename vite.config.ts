import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/natal/',
  build: { outDir: 'dist/natal', emptyOutDir: true },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
})
