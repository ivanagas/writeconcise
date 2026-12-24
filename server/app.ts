// The whole API: a Request in, a Response out. Vercel runs it through
// api/index.ts, and vite.config.ts serves it in development.
import { z } from 'zod'
import { MAX_AI_TEXT } from '../src/lib/api.js'
import { aiEnabled, suggestCuts } from './ai.js'
import { auth } from './auth.js'
import { reportingFailedEmail } from './email.js'
import { finishRun, reserveRun, runsLeft } from './runs.js'
import * as store from './store.js'

const words = z.array(z.string().min(1).max(500)).max(2000)
const articleInput = z.object({ body: z.string().max(500_000), revision: z.number().int().nullable() })
const setInput = z.object({ name: z.string().trim().min(1).max(60), words: words.min(1) })
const defaultsInput = z.object({
  words,
  checks: z.array(z.enum(['longSentences', 'passive', 'repeated', 'lyWords', 'contractions'])).max(5),
  wordLimit: z.number().int().positive().max(10_000_000).nullable(),
})
const suggestionsInput = z.object({ text: z.string().max(MAX_AI_TEXT).refine(text => text.trim()) })

const fail = (status: number, error: string, code?: string) => Response.json({ error, code }, { status })
const done = () => Response.json({})

// Postgres text can't hold a null character, and some PDFs paste them.
const withoutNulls = (_: string, value: unknown) => (typeof value === 'string' ? value.replaceAll('\0', '') : value)

async function suggestions(userId: string, text: string) {
  const run = await reserveRun(userId)
  if (run === 'LIMIT_REACHED') return fail(403, 'No free tries left', run)
  if (run === 'BUSY') return fail(503, 'Too many requests today', run)
  try {
    const { suggestions, usage } = await suggestCuts(text)
    await finishRun(run.id, { counted: suggestions.length > 0, usage })
    return Response.json({ suggestions, left: await runsLeft(userId) })
  } catch (error) {
    // Never the message: it can quote the person's text.
    const { name, status } = error as { name?: string; status?: number }
    console.error('AI suggestions failed:', name, status ?? '')
    await finishRun(run.id, { counted: false })
    return fail(502, 'No suggestions came back', 'AI_FAILED')
  }
}

async function route(request: Request): Promise<Response> {
  const [, , resource, id] = new URL(request.url).pathname.split('/')
  if (resource === 'auth') return reportingFailedEmail(() => auth.handler(request))

  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return fail(401, 'Sign in first')
  const userId = session.user.id

  if (id !== undefined && !z.uuid().safeParse(id).success) return fail(404, 'Not found')
  const input = async <T>(schema: z.ZodType<T>) => schema.parse(JSON.parse(await request.text(), withoutNulls))

  switch (`${request.method} ${resource}${id ? '/id' : ''}`) {
    case 'GET library': {
      const [articles, sets, defaults, suggestionsLeft] = await Promise.all([
        store.listArticles(userId), store.listSets(userId), store.getDefaults(userId),
        aiEnabled() ? runsLeft(userId) : 0,
      ])
      return Response.json({ user: { id: userId, email: session.user.email }, articles, sets, defaults, suggestionsLeft })
    }
    case 'DELETE account':
      await store.deleteUser(userId, session.user.email)
      return done()
    case 'GET words':
      return Response.json(await store.listFrequentWords(userId))
    case 'GET articles/id': {
      const article = await store.getArticle(userId, id!)
      return article ? Response.json(article) : fail(404, 'Not found')
    }
    case 'PUT articles/id': {
      const { body, revision } = await input(articleInput)
      const saved = await store.saveArticle(userId, id!, body, revision)
      return saved ? Response.json(saved) : fail(409, 'This article changed somewhere else')
    }
    case 'DELETE articles/id': {
      const deleted = await store.deleteArticle(userId, id!)
      return deleted ? Response.json(deleted) : fail(404, 'Not found')
    }
    case 'PUT sets': {
      const { name, words } = await input(setInput)
      return Response.json(await store.saveSet(userId, name, words))
    }
    case 'DELETE sets/id':
      await store.deleteSet(userId, id!)
      return done()
    case 'PUT defaults':
      await store.saveDefaults(userId, await input(defaultsInput))
      return done()
    case 'POST suggestions':
      if (!aiEnabled()) break
      return suggestions(userId, (await input(suggestionsInput)).text)
    case 'DELETE defaults':
      await store.deleteDefaults(userId)
      return done()
  }
  return fail(404, 'Not found')
}

export async function handle(request: Request): Promise<Response> {
  let response: Response
  try {
    response = await route(request)
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      response = fail(400, 'That can’t be saved')
    } else {
      // The stack only: a database error's other fields can hold people's writing.
      console.error(error instanceof Error ? error.stack : 'Unknown error')
      response = fail(500, 'Something went wrong')
    }
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
