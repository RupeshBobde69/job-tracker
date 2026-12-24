import { pool } from './db.js';

// Counts live in Postgres because the hosted API can run as several instances that share no memory.
// It's one statement, so parallel requests can't slip past the limit.
export async function withinLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { rows } = await pool.query(
    `INSERT INTO rate_limits AS r (key, hits, resets_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.hits + 1 END,
       resets_at = CASE WHEN r.resets_at <= now() THEN EXCLUDED.resets_at ELSE r.resets_at END
     RETURNING hits`,
    [key, windowSeconds],
  );
  return rows[0].hits <= max;
}

export async function refund(key: string): Promise<void> {
  await pool.query('UPDATE rate_limits SET hits = hits - 1 WHERE key = $1 AND hits > 0', [key]);
}
