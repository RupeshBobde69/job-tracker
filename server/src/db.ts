import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { readFile } from 'node:fs/promises';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/jobtracker',
});
// Closes idle connections before Vercel pauses the API. Does nothing elsewhere.
attachDatabasePool(pool);
// Neon drops idle connections when it sleeps. Without a listener that would crash the process.
pool.on('error', (e) => console.error('idle database connection lost:', e.message));

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates (avoids timezone shifts).
pg.types.setTypeParser(1082, (v) => v);

export async function initDb(): Promise<void> {
  const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}
