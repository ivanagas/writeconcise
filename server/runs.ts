// The limits on AI suggestions. Every request to the AI is reserved here first,
// so that nobody can get more than their free tries or run up the bill.
import { pool } from './db.js'

export const FREE_RUNS = 5
// Tries that gave nothing are free, but only up to this many tries in all.
const MAX_ATTEMPTS = 10

// Across everyone, in any 24 hours. It caps the bill however many accounts someone makes.
const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT || 50)

const LEFT = `greatest(0, least(${FREE_RUNS} - count(*) filter (where counted), ${MAX_ATTEMPTS} - count(*)))::int as left`

export async function runsLeft(userId: string): Promise<number> {
  const { rows } = await pool.query(`select ${LEFT} from ai_runs where user_id = $1`, [userId])
  return rows[0].left
}

export async function reserveRun(userId: string): Promise<{ id: string } | 'LIMIT_REACHED' | 'BUSY'> {
  const client = await pool.connect()
  try {
    await client.query('begin')
    // One at a time, or requests sent together could all pass the same check.
    await client.query('select pg_advisory_xact_lock(7203942)')
    const { rows: [mine] } = await client.query(`select ${LEFT} from ai_runs where user_id = $1`, [userId])
    const { rows: [all] } = await client.query(
      `select count(*)::int as runs from ai_runs where created_at > now() - interval '1 day'`,
    )
    const refused = mine.left < 1 ? 'LIMIT_REACHED' : all.runs >= dailyLimit() ? 'BUSY' : null
    const { rows } = refused ? { rows: [] } : await client.query('insert into ai_runs (user_id) values ($1) returning id', [userId])
    await client.query('commit')
    client.release()
    return refused ?? rows[0]
  } catch (error) {
    // Closes the connection, which also rolls back.
    client.release(true)
    throw error
  }
}

export async function finishRun(id: string, { counted, usage }: { counted: boolean; usage?: { input: number; output: number } }) {
  await pool.query('update ai_runs set counted = $2, input_tokens = $3, output_tokens = $4 where id = $1', [
    id, counted, usage?.input ?? null, usage?.output ?? null,
  ])
}
