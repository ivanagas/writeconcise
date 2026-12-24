import pg from 'pg'

// Neon's pooler sits in front of the database, so each instance only needs a few.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 5000,
})
// An idle connection that drops is replaced; without a listener it would crash the process.
pool.on('error', error => console.error('Idle database connection failed:', error.message))
