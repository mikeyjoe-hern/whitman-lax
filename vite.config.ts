import { defineConfig } from 'vite'

// GitHub Pages serves the site from /whitman-lax/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/whitman-lax/' : '/',
  server: { port: 5173, strictPort: true },
}))
