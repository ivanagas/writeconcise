// The whole API: a Request in, a Response out. Vercel runs it through
// api/index.ts, and vite.config.ts serves it in development.
import { z } from 'zod'
import { auth } from './auth.js'
import { reportingFailedEmail } from './email.js'
import * as store from './store.js'

const words = z.array(z.string().min(1).max(500)).max(2000)
const articleInput = z.object({ body: z.string().max(500_000), revision: z.number().int().nullable() })
const setInput = z.object({ name: z.string().trim().min(1).max(60), words: words.min(1) })
const defaultsInput = z.object({
  words,
  checks: z.array(z.enum(['longSentences', 'passive', 'repeated', 'lyWords', 'contractions'])).max(5),
  wordLimit: z.number().int().positive().max(10_000_000).nullable(),
})

const fail = (status: number, error: string) => Response.json({ error }, { status })
const done = () => Response.json({})

// Postgres text can't hold a null character, and some PDFs paste them.
const withoutNulls = (_: string, value: unknown) => (typeof value === 'string' ? value.replaceAll('\0', '') : value)

async function route(request: Request): Promise<Response> {
  const [, , resource, id, action] = new URL(request.url).pathname.split('/')
  if (resource === 'auth') return reportingFailedEmail(() => auth.handler(request))

  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return fail(401, 'Sign in first')
  const userId = session.user.id

  if (id !== undefined && !z.uuid().safeParse(id).success) return fail(404, 'Not found')
  const input = async <T>(schema: z.ZodType<T>) => schema.parse(JSON.parse(await request.text(), withoutNulls))

  switch (`${request.method} ${resource}${id ? '/id' : ''}${action ? `/${action}` : ''}`) {
    case 'GET library': {
      const [articles, sets, defaults] = await Promise.all([
        store.listArticles(userId), store.listSets(userId), store.getDefaults(userId), store.purgeDeleted(),
      ])
      return Response.json({ user: { id: userId, email: session.user.email }, articles, sets, defaults })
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
    case 'DELETE articles/id':
      return (await store.deleteArticle(userId, id!)) ? done() : fail(404, 'Not found')
    case 'POST articles/id/undelete': {
      const article = await store.undeleteArticle(userId, id!)
      return article ? Response.json(article) : fail(404, 'Not found')
    }
    case 'GET articles/id/versions':
      return Response.json(await store.listVersions(userId, id!))
    case 'POST articles/id/versions':
      return (await store.keepCurrentVersion(userId, id!)) ? done() : fail(404, 'Not found')
    case 'GET versions/id': {
      const version = await store.getVersion(userId, id!)
      return version ? Response.json(version) : fail(404, 'Not found')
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
