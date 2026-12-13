import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

// GitHub Pages serves the site from /whitman-lax/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/whitman-lax/' : '/',
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        playbook: resolve(import.meta.dirname, 'playbook/index.html'),
      },
    },
  },
}))
