import { createRequire } from 'node:module'
import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  // The report uses only upright text. Keep pdfmake's bundled fonts offline,
  // but don't ship two unused italic families in the lazy export module.
  plugins: [{
    name: 'report-fonts',
    resolveId(id) { if (id === 'virtual:report-fonts') return '\0' + id },
    load(id) {
      if (id !== '\0virtual:report-fonts') return
      const files = createRequire(import.meta.url)('pdfmake/build/vfs_fonts') as Record<string, string>
      const fonts = ['Roboto-Regular.ttf', 'Roboto-Medium.ttf'].map(name => {
        if (!files[name]) throw new Error('Missing PDF font ' + name)
        return [name, files[name]]
      })
      return 'export default ' + JSON.stringify(Object.fromEntries(fonts))
    },
  }],
  base: './', // GitHub Pages serves it from a subfolder
  server: { fs: { allow: ['..'] } },
  // They load on the first click. Without this, that click makes the development server reload the page.
  optimizeDeps: { include: ['@stellar/stellar-sdk', '@stellar/varial-sdk'] },
  build: { outDir: '../dist', emptyOutDir: true, rolldownOptions: { input: ['web/index.html', 'web/lab.html', 'web/app.html', 'web/docs.html', 'web/enterprise.html'] } },
})
