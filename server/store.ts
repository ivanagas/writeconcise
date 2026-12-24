// Every query on people's saved work. Each takes the signed-in user's id and
// filters by it: that is what keeps one person's writing from another.
import { countWords, frequentWords } from '../src/lib/analysis.js'
import type { ArticleSummary, Defaults, HighlightSet, VersionSummary } from '../src/lib/api.js'
import { pool, transaction } from './db.js'
import { keepVersion, keepVersionIfUseful, type SavedArticle } from './versions.js'

const SUMMARY = 'id, title, revision, updated_at as "updatedAt", words, longest_words as "longestWords"'
const SAVED = 'id, body, longest_words as "longestWords", created_at as "createdAt", updated_at as "updatedAt"'

// Everything saved goes with the user row. The code requests are kept by email.
export async function deleteUser(userId: string, email: string) {
  await pool.query('delete from "user" where id = $1', [userId])
  await pool.query('delete from verification where identifier = $1', [`sign-in-otp-${email}`])
}

export async function listArticles(userId: string): Promise<ArticleSummary[]> {
  const { rows } = await pool.query(`select ${SUMMARY} from articles where user_id = $1 and deleted_at is null order by updated_at desc`, [userId])
  return rows
}

export async function getArticle(userId: string, id: string): Promise<(ArticleSummary & { body: string }) | undefined> {
  const { rows } = await pool.query(`select ${SUMMARY}, body from articles where user_id = $1 and id = $2 and deleted_at is null`, [userId, id])
  return rows[0]
}

// Saves on top of the given revision, or as a new article without one. Returns
// undefined when the saved copy has moved on or is gone, and changes nothing.
export async function saveArticle(userId: string, id: string, body: string, revision: number | null): Promise<ArticleSummary | undefined> {
  const saved = revision === null ? await insertArticle(userId, id, body) : await updateArticle(userId, id, body, revision)
  if (saved) return saved
  // The same save sent again, because the first answer got lost.
  const { rows: same } = await pool.query(
    `select ${SUMMARY} from articles where id = $1 and user_id = $2 and body = $3 and deleted_at is null`,
    [id, userId, body],
  )
  return same[0]
}

async function insertArticle(userId: string, id: string, body: string): Promise<ArticleSummary | undefined> {
  const { rows } = await pool.query(
    `insert into articles (id, user_id, body, words, longest_words) values ($1, $2, $3, $4, $4)
     on conflict (id) do nothing returning ${SUMMARY}`,
    [id, userId, body, countWords(body)],
  )
  return rows[0]
}

function updateArticle(userId: string, id: string, body: string, revision: number): Promise<ArticleSummary | undefined> {
  return transaction(async client => {
    const { rows: [article] } = await client.query<SavedArticle>(
      `select ${SAVED} from articles where id = $1 and user_id = $2 and revision = $3 and deleted_at is null for update`,
      [id, userId, revision],
    )
    if (!article) return undefined
    await keepVersionIfUseful(client, article, body)
    const { rows } = await client.query(
      `update articles set body = $3, words = $4, longest_words = greatest(longest_words, $4),
         revision = revision + 1, updated_at = now()
       where id = $1 and user_id = $2 returning ${SUMMARY}`,
      [id, userId, body, countWords(body)],
    )
    return rows[0]
  })
}

export async function deleteArticle(userId: string, id: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'update articles set deleted_at = now() where user_id = $1 and id = $2 and deleted_at is null',
    [userId, id],
  )
  return rowCount === 1
}

export async function undeleteArticle(userId: string, id: string): Promise<ArticleSummary | undefined> {
  const { rows } = await pool.query(
    `update articles set deleted_at = null where user_id = $1 and id = $2 returning ${SUMMARY}`,
    [userId, id],
  )
  return rows[0]
}

// The one query that isn't about a single person: articles anyone deleted more
// than a day ago go for good, along with their versions.
export async function purgeDeleted() {
  await pool.query("delete from articles where deleted_at < now() - interval '1 day'")
}

// Newest first.
export async function listVersions(userId: string, articleId: string): Promise<VersionSummary[]> {
  const { rows } = await pool.query(
    `select v.id, v.words, v.written_at as "writtenAt" from article_versions v join articles a on a.id = v.article_id
     where a.user_id = $1 and a.id = $2 and a.deleted_at is null order by v.written_at desc, v.kept_at desc`,
    [userId, articleId],
  )
  return rows
}

export async function getVersion(userId: string, id: string): Promise<{ body: string } | undefined> {
  const { rows } = await pool.query(
    `select v.body from article_versions v join articles a on a.id = v.article_id
     where a.user_id = $1 and v.id = $2 and a.deleted_at is null`,
    [userId, id],
  )
  return rows[0]
}

// Keeps the article as it is now, whatever the usual rules say.
export function keepCurrentVersion(userId: string, articleId: string): Promise<boolean> {
  return transaction(async client => {
    const { rows: [article] } = await client.query<SavedArticle>(
      `select ${SAVED} from articles where user_id = $1 and id = $2 and deleted_at is null for update`,
      [userId, articleId],
    )
    if (article) await keepVersion(client, article)
    return Boolean(article)
  })
}

export async function listFrequentWords(userId: string) {
  const { rows } = await pool.query('select body from articles where user_id = $1 and deleted_at is null order by updated_at desc limit 100', [userId])
  return frequentWords(rows.map(row => row.body))
}

export async function listSets(userId: string): Promise<HighlightSet[]> {
  const { rows } = await pool.query('select id, name, words from highlight_sets where user_id = $1 order by lower(name)', [userId])
  return rows
}

// A set with the same name is replaced.
export async function saveSet(userId: string, name: string, words: string[]): Promise<HighlightSet> {
  const { rows } = await pool.query(
    `insert into highlight_sets (user_id, name, words) values ($1, $2, $3)
     on conflict (user_id, lower(name)) do update set name = excluded.name, words = excluded.words, updated_at = now()
     returning id, name, words`,
    [userId, name, words],
  )
  return rows[0]
}

export async function deleteSet(userId: string, id: string) {
  await pool.query('delete from highlight_sets where user_id = $1 and id = $2', [userId, id])
}

export async function getDefaults(userId: string): Promise<Defaults | null> {
  const { rows } = await pool.query('select words, checks, word_limit as "wordLimit" from defaults where user_id = $1', [userId])
  return rows[0] ?? null
}

export async function saveDefaults(userId: string, { words, checks, wordLimit }: Defaults) {
  await pool.query(
    `insert into defaults (user_id, words, checks, word_limit) values ($1, $2, $3, $4)
     on conflict (user_id) do update set words = excluded.words, checks = excluded.checks,
       word_limit = excluded.word_limit, updated_at = now()`,
    [userId, words, checks, wordLimit],
  )
}

export async function deleteDefaults(userId: string) {
  await pool.query('delete from defaults where user_id = $1', [userId])
}
