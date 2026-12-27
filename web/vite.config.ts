import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  base: './', // GitHub Pages serves it from a subfolder
  server: { fs: { allow: ['..'] } },
  // They load on the first click. Without this, that click makes the development server reload the page.
  optimizeDeps: { include: ['@stellar/stellar-sdk', '@stellar/varial-sdk'] },
  build: { outDir: '../dist', emptyOutDir: true, rolldownOptions: { input: ['web/index.html', 'web/lab.html', 'web/app.html'] } },
})
