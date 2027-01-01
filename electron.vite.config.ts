import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// Added to the packaged page only: the dev server needs inline scripts for hot reload.
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'self'; font-src 'self' data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: cover: https://image.tmdb.org https://covers.openlibrary.org https://*.mzstatic.com; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com"
    },
    injectTo: 'head-prepend'
  }]
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: { plugins: [react(), csp] }
})
