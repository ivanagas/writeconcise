// Builds the extension once before the tests, talking to the test server.
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

export const SITE = 'http://localhost:8080'
export const EXTENSION = fileURLToPath(new URL('../dist-extension-test', import.meta.url))

export default async function buildExtension() {
  process.env.EXTENSION_SITE = SITE
  process.env.EXTENSION_OUT = EXTENSION
  await build({ configFile: 'extension/vite.config.ts', logLevel: 'warn' })
}
