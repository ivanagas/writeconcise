// Which earlier versions of an article are kept. Articles save every time
// someone pauses, so keeping every save would bury the useful ones. Before a
// save replaces the text, the old text is kept when:
// - it's ten minutes since a version was last kept, or
// - the save removes a passage that no kept version has, or
// - it's the longest draft so far and is about to get shorter. There is only
//   one of these at a time.
// These functions trust the article they're given: store.ts checks whose it is.
import type { PoolClient } from 'pg'
import { countWords, wordsLost } from '../src/lib/analysis.js'

const PASSAGE_WORDS = 20
const MAX_VERSIONS = 50

export interface SavedArticle {
  id: string
  body: string
  longestWords: number
  createdAt: Date
  updatedAt: Date
}

export async function keepVersion(client: PoolClient, { id, body, updatedAt }: SavedArticle, rolling = false) {
  const words = countWords(body)
  // Going back and forth between versions shouldn't list the same text twice.
  const { rowCount } = await client.query(
    'update article_versions set rolling = rolling and $4 where article_id = $1 and words = $2 and body = $3',
    [id, words, body, rolling],
  )
  if (rowCount) return
  await client.query(
    'insert into article_versions (article_id, body, words, rolling, written_at) values ($1, $2, $3, $4, $5)',
    [id, body, words, rolling, updatedAt],
  )
  await client.query(
    `delete from article_versions where id in (
       select id from article_versions
       where article_id = $1 and words < (select longest_words from articles where id = $1)
       order by kept_at desc offset $2
     )`,
    [id, MAX_VERSIONS],
  )
}

// Called before a save replaces the article's text with newBody.
export async function keepVersionIfUseful(client: PoolClient, article: SavedArticle, newBody: string) {
  const { id, body, longestWords, createdAt } = article
  if (body === newBody) return
  const { rows: [last] } = await client.query(
    `select (select body from article_versions where article_id = $1 order by kept_at desc limit 1) as body,
       coalesce((select max(kept_at) from article_versions where article_id = $1 and not rolling), $2)
         < now() - interval '10 minutes' as due`,
    [id, createdAt],
  )
  const useful = last.due || wordsLost(body, [newBody, last.body ?? '']) >= PASSAGE_WORDS
  const words = countWords(body)
  const longest = words >= longestWords && countWords(newBody) < words
  if (useful || longest) await keepVersion(client, article, !useful)
  if (longest) {
    await client.query('delete from article_versions where article_id = $1 and rolling and body <> $2', [id, body])
  }
}
