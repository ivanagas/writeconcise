import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte()],
  // analytics.ts treats localhost:8080 as development. The tests also open the app
  // by IP address, and "localhost" alone can end up on IPv6 only.
  server: { host: '127.0.0.1', port: 8080, strictPort: true },
  preview: { host: '127.0.0.1', port: 8080, strictPort: true },
})
