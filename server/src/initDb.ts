import { initDb, pool } from './db.js';

await initDb();
await pool.end();
console.log('database ready');
