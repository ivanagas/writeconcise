// Applies the files in migrations/ that this database hasn't had yet, in name
// order. Runs before each Vercel build. Does nothing without a DATABASE_URL.
import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

const folder = new URL('../migrations/', import.meta.url)

if (!process.env.DATABASE_URL) {
  console.log('No DATABASE_URL, so no migrations to run.')
} else {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    // One transaction: a failed migration leaves the database as it was, and the
    // lock makes a second build wait its turn.
    await client.query('begin')
    await client.query('select pg_advisory_xact_lock(7203941)')
    await client.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())')
    const { rows } = await client.query('select name from migrations')
    const applied = new Set(rows.map(row => row.name))
    const files = (await readdir(folder)).filter(name => name.endsWith('.sql') && !applied.has(name)).sort()
    for (const name of files) {
      await client.query(await readFile(new URL(name, folder), 'utf8'))
      await client.query('insert into migrations (name) values ($1)', [name])
      console.log(`Applied ${name}`)
    }
    await client.query('commit')
    if (!files.length) console.log('The database is up to date.')
  } finally {
    await client.end()
  }
}
