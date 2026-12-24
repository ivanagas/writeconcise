import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'
import { manifest } from './manifest.ts'

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

// Where accounts live. The tests use a local server instead.
const site = process.env.EXTENSION_SITE ?? 'https://www.writeconcise.com'

function extensionFiles(): Plugin {
  return {
    name: 'extension-files',
    generateBundle(_, bundle) {
      // Chrome runs page.js as a plain script, more than once on the same page.
      const page = bundle['page.js']
      if (page?.type !== 'chunk' || page.imports.length) this.error('page.js must not import other files')
      page.code = `(() => {\n${page.code}\n})()\n`
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest(site), null, 2) })
    },
  }
}

export default defineConfig({
  root: path('.'),
  plugins: [svelte({ configFile: path('../svelte.config.js') }), extensionFiles()],
  define: {
    __ACCOUNTS__: true,
    'import.meta.env.VITE_API_ORIGIN': JSON.stringify(site),
  },
  resolve: {
    // Nothing from the extension goes to PostHog.
    alias: [{ find: /^.*\/lib\/analytics$/, replacement: path('src/analytics.ts') }],
  },
  build: {
    outDir: path(process.env.EXTENSION_OUT ?? '../dist-extension'),
    emptyOutDir: true,
    target: 'chrome116',
    modulePreload: false,
    rollupOptions: {
      input: { panel: path('panel.html'), background: path('src/background.ts'), page: path('src/page.ts') },
      output: { entryFileNames: '[name].js' },
    },
  },
})
