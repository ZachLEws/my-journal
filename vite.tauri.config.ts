import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Rust version shows the same interface as the Electron one; src-tauri/src/bridge.js connects it.
export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  server: { port: 5183, strictPort: true },
  build: { outDir: '../../out-tauri', emptyOutDir: true, target: 'esnext' }
})
