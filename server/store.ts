// Every query on people's saved work. Each takes the signed-in user's id and
// filters by it: that is what keeps one person's writing from another.
import { frequentWords } from '../src/lib/analysis.js'
import type { ArticleSummary, Defaults, HighlightSet } from '../src/lib/api.js'
import { pool } from './db.js'

const SUMMARY = 'id, title, revision, updated_at as "updatedAt"'

// Everything saved goes with the user row. The code requests are kept by email.
export async function deleteUser(userId: string, email: string) {
  await pool.query('delete from "user" where id = $1', [userId])
  await pool.query('delete from verification where identifier = $1', [`sign-in-otp-${email}`])
}

export async function listArticles(userId: string): Promise<ArticleSummary[]> {
  const { rows } = await pool.query(`select ${SUMMARY} from articles where user_id = $1 order by updated_at desc`, [userId])
  return rows
}

export async function getArticle(userId: string, id: string): Promise<(ArticleSummary & { body: string }) | undefined> {
  const { rows } = await pool.query(`select ${SUMMARY}, body from articles where user_id = $1 and id = $2`, [userId, id])
  return rows[0]
}

// Saves on top of the given revision, or as a new article without one. Returns
// undefined when the saved copy has moved on or is gone, and changes nothing.
export async function saveArticle(userId: string, id: string, body: string, revision: number | null): Promise<ArticleSummary | undefined> {
  const { rows } = revision === null
    ? await pool.query(
        `insert into articles (id, user_id, body) values ($1, $2, $3) on conflict (id) do nothing returning ${SUMMARY}`,
        [id, userId, body],
      )
    : await pool.query(
        `update articles set body = $3, revision = revision + 1, updated_at = now()
         where id = $1 and user_id = $2 and revision = $4 returning ${SUMMARY}`,
        [id, userId, body, revision],
      )
  if (rows[0]) return rows[0]
  // The same save sent again, because the first answer got lost.
  const { rows: same } = await pool.query(
    `select ${SUMMARY} from articles where id = $1 and user_id = $2 and body = $3`,
    [id, userId, body],
  )
  return same[0]
}

export async function deleteArticle(userId: string, id: string): Promise<{ body: string } | undefined> {
  const { rows } = await pool.query('delete from articles where user_id = $1 and id = $2 returning body', [userId, id])
  return rows[0]
}

export async function listFrequentWords(userId: string) {
  const { rows } = await pool.query('select body from articles where user_id = $1 order by updated_at desc limit 100', [userId])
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
