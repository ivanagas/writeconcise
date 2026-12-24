import pg from 'pg'

// Neon's pooler sits in front of the database, so each instance only needs a few.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 5000,
})
// An idle connection that drops is replaced; without a listener it would crash the process.
pool.on('error', error => console.error('Idle database connection failed:', error.message))

// Runs queries that have to all work or not happen at all.
export async function transaction<T>(run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  let broken = false
  try {
    await client.query('begin')
    const result = await run(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => (broken = true))
    throw error
  } finally {
    client.release(broken)
  }
}
