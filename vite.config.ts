import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte()],
  // analytics.ts treats localhost:8080 as development.
  server: { port: 8080, strictPort: true },
  preview: { port: 8080, strictPort: true },
})
