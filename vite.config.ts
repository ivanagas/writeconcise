import { Readable } from 'node:stream'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Vercel serves /api from api/index.ts. This does the same in development.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { handle } = await server.ssrLoadModule('/server/app.ts') as typeof import('./server/app')
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
          const response = await handle(new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method,
            headers: Object.entries(req.headers).map(([name, value]) => [name, String(value)] as [string, string]),
            ...(hasBody && { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' }),
          }))
          res.statusCode = response.status
          for (const [name, value] of response.headers) if (name !== 'set-cookie') res.setHeader(name, value)
          res.setHeader('set-cookie', response.headers.getSetCookie())
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // The server code reads process.env, which Vite doesn't fill from .env files.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  Object.assign(process.env, env)
  // Without all of these, sign-in is left out. Development prints the codes instead of emailing them.
  const accounts = Boolean(env.DATABASE_URL && env.BETTER_AUTH_SECRET && (env.RESEND_API_KEY || !env.VERCEL))
  return {
    plugins: [svelte(), devApi()],
    // AI suggestions need an account, and a key that pays for them.
    define: { __ACCOUNTS__: accounts, __AI__: Boolean(accounts && env.ANTHROPIC_API_KEY) },
    // analytics.ts treats localhost:8080 as development. The tests also open the app
    // by IP address, and "localhost" alone can end up on IPv6 only.
    server: { host: '127.0.0.1', port: 8080, strictPort: true },
    preview: { host: '127.0.0.1', port: 8080, strictPort: true },
  }
})
