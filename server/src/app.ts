import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import { signToken, requireAuth, type AuthedRequest } from './auth.js';
import { validateCredentials, validateApplication } from './validate.js';
import { withinLimit, refund } from './rateLimit.js';
import { validateSkillGap, analyzeSkillGap, AiNotConfiguredError, AiBadResponseError } from './skillGap.js';

const DAY = 24 * 60 * 60;

export const app = express();
// Vercel puts the visitor's address in X-Forwarded-For. Trusting that one hop makes req.ip the visitor, not Vercel.
app.set('trust proxy', 1);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/auth/register', async (req, res, next) => {
  try {
    const v = validateCredentials(req.body);
    if (!v.ok) return void res.status(400).json({ errors: v.errors });
    const hash = await bcrypt.hash(v.value.password, 10);
    const { rows } = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id',
      [v.value.email, hash],
    );
    if (!rows[0]) return void res.status(409).json({ error: 'email already registered' });
    res.status(201).json({ token: signToken(rows[0].id) });
  } catch (e) {
    next(e);
  }
});

app.post('/auth/login', async (req, res, next) => {
  try {
    const v = validateCredentials(req.body);
    if (!v.ok) return void res.status(400).json({ errors: v.errors });
    // Counted before the password check so a burst of parallel guesses is stopped too. A correct login is refunded.
    const limitKey = `login:${req.ip}`;
    if (!(await withinLimit(limitKey, 10, 15 * 60))) {
      return void res.status(429).json({ error: 'too many wrong logins, try again in 15 minutes' });
    }
    const { rows } = await pool.query('SELECT id, password_hash FROM users WHERE email = $1', [v.value.email]);
    const ok = rows[0] && (await bcrypt.compare(v.value.password, rows[0].password_hash));
    if (!ok) return void res.status(401).json({ error: 'wrong email or password' });
    await refund(limitKey);
    res.json({ token: signToken(rows[0].id) });
  } catch (e) {
    next(e);
  }
});

const COLS = 'id, company, role, status, applied_on, notes, created_at, updated_at';

app.get('/applications', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLS} FROM applications WHERE user_id = $1 ORDER BY updated_at DESC, id DESC`,
      [req.userId],
    );
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

app.post('/applications', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const v = validateApplication(req.body);
    if (!v.ok) return void res.status(400).json({ errors: v.errors });
    const a = v.value;
    const { rows } = await pool.query(
      `INSERT INTO applications (user_id, company, role, status, applied_on, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLS}`,
      [req.userId, a.company, a.role, a.status, a.applied_on, a.notes],
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

app.patch('/applications/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return void res.status(404).json({ error: 'not found' });
    const v = validateApplication(req.body, true);
    if (!v.ok) return void res.status(400).json({ errors: v.errors });
    // Column names come only from the validator's fixed keys, never from the request.
    const entries = Object.entries(v.value);
    const sets = entries.map(([k], i) => `${k} = $${i + 3}`).join(', ');
    const { rows } = await pool.query(
      `UPDATE applications SET ${sets}, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING ${COLS}`,
      [id, req.userId, ...entries.map(([, val]) => val)],
    );
    if (!rows[0]) return void res.status(404).json({ error: 'not found' });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

app.delete('/applications/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return void res.status(404).json({ error: 'not found' });
    const { rowCount } = await pool.query('DELETE FROM applications WHERE id = $1 AND user_id = $2', [id, req.userId]);
    if (!rowCount) return void res.status(404).json({ error: 'not found' });
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

app.post('/skill-gap', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const v = validateSkillGap(req.body);
    if (!v.ok) return void res.status(400).json({ errors: v.errors });
    // The total cap protects the OpenAI bill: without it, someone could keep making new accounts.
    if (!(await withinLimit(`ai:${req.userId}`, 10, DAY)) || !(await withinLimit('ai:total', 50, DAY))) {
      return void res.status(429).json({ error: 'daily limit for AI checks reached, try again tomorrow' });
    }
    res.json(await analyzeSkillGap(v.value));
  } catch (e) {
    if (e instanceof AiNotConfiguredError) return void res.status(503).json({ error: 'AI feature is not configured' });
    if (e instanceof AiBadResponseError) return void res.status(502).json({ error: 'AI returned an unusable answer, try again' });
    next(e);
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if ((err as { type?: string }).type === 'entity.parse.failed') return void res.status(400).json({ error: 'invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'internal error' });
});

// Vercel keeps /api in the path. Everywhere else Next.js removes it before calling this API.
export const vercelApp = express().use('/api', app);
