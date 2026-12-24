import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { app, vercelApp } from '../../src/app.js';
import { pool, initDb } from '../../src/db.js';

beforeAll(initDb);
beforeEach(() => pool.query('TRUNCATE users, applications, rate_limits RESTART IDENTITY CASCADE'));
afterAll(() => pool.end());

async function registerUser(email = 'asha@example.com'): Promise<string> {
  const res = await request(app).post('/auth/register').send({ email, password: 'password123' });
  expect(res.status).toBe(201);
  return res.body.token;
}

describe('health', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('answers under /api on Vercel', async () => {
    const res = await request(vercelApp).get('/api/health');
    expect(res.body).toEqual({ ok: true });
  });
});

describe('auth', () => {
  it('registers, then logs in with the same credentials', async () => {
    await registerUser();
    const res = await request(app).post('/auth/login').send({ email: 'ASHA@example.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser();
    const res = await request(app).post('/auth/register').send({ email: 'asha@example.com', password: 'password123' });
    expect(res.status).toBe(409);
  });

  it('rejects a wrong password with 401 and does not say which part was wrong', async () => {
    await registerUser();
    const res = await request(app).post('/auth/login').send({ email: 'asha@example.com', password: 'wrongpass1' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('wrong email or password');
  });

  it('blocks an address after 10 wrong logins, even with the right password, until the window ends', async () => {
    await registerUser();
    const login = (password: string, ip = '203.0.113.7') =>
      request(app).post('/auth/login').set('X-Forwarded-For', ip).send({ email: 'asha@example.com', password });

    await login('password123'); // a correct login must not use up an attempt
    const burst = await Promise.all(Array.from({ length: 12 }, () => login('wrongpass1')));
    expect(burst.filter((r) => r.status === 401)).toHaveLength(10);
    expect(burst.filter((r) => r.status === 429)).toHaveLength(2);
    expect((await login('password123')).status).toBe(429);
    expect((await login('password123', '203.0.113.8')).status).toBe(200);

    await pool.query('UPDATE rate_limits SET resets_at = now()');
    expect((await login('password123')).status).toBe(200);
  });

  it('returns 400 with errors for invalid input', async () => {
    const res = await request(app).post('/auth/register').send({ email: 'nope', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveLength(2);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app).post('/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
  });

  it('never stores the plain-text password', async () => {
    await registerUser();
    const { rows } = await pool.query('SELECT password_hash FROM users');
    expect(rows[0].password_hash).not.toContain('password123');
  });
});

describe('applications', () => {
  it('requires a token', async () => {
    expect((await request(app).get('/applications')).status).toBe(401);
    expect((await request(app).get('/applications').set('Authorization', 'Bearer garbage')).status).toBe(401);
  });

  it('creates, lists, updates and deletes an application', async () => {
    const token = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post('/applications')
      .set(auth)
      .send({ company: 'Acme', role: 'QA Intern', applied_on: '2026-12-18' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ company: 'Acme', role: 'QA Intern', status: 'applied', applied_on: '2026-12-18' });

    const list = await request(app).get('/applications').set(auth);
    expect(list.body).toHaveLength(1);

    const updated = await request(app).patch(`/applications/${created.body.id}`).set(auth).send({ status: 'interview' });
    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe('interview');
    expect(updated.body.company).toBe('Acme');

    const del = await request(app).delete(`/applications/${created.body.id}`).set(auth);
    expect(del.status).toBe(204);
    expect((await request(app).get('/applications').set(auth)).body).toHaveLength(0);
  });

  it('rejects invalid input with 400', async () => {
    const token = await registerUser();
    const res = await request(app)
      .post('/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({ company: 'Acme', role: 'Dev', status: 'ghosted' });
    expect(res.status).toBe(400);
  });

  it("does not let one user see, edit or delete another user's applications", async () => {
    const asha = await registerUser('asha@example.com');
    const ravi = await registerUser('ravi@example.com');
    const created = await request(app)
      .post('/applications')
      .set('Authorization', `Bearer ${asha}`)
      .send({ company: 'Acme', role: 'Dev' });

    const raviAuth = { Authorization: `Bearer ${ravi}` };
    expect((await request(app).get('/applications').set(raviAuth)).body).toHaveLength(0);
    expect((await request(app).patch(`/applications/${created.body.id}`).set(raviAuth).send({ status: 'offer' })).status).toBe(404);
    expect((await request(app).delete(`/applications/${created.body.id}`).set(raviAuth)).status).toBe(404);
  });

  it('returns 404 for an id that does not exist or is not a number', async () => {
    const token = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).patch('/applications/9999').set(auth).send({ status: 'offer' })).status).toBe(404);
    expect((await request(app).delete('/applications/abc').set(auth)).status).toBe(404);
  });

  it('cannot change the owner through a PATCH body', async () => {
    const asha = await registerUser('asha@example.com');
    await registerUser('ravi@example.com');
    const created = await request(app)
      .post('/applications')
      .set('Authorization', `Bearer ${asha}`)
      .send({ company: 'Acme', role: 'Dev' });
    const res = await request(app)
      .patch(`/applications/${created.body.id}`)
      .set('Authorization', `Bearer ${asha}`)
      .send({ user_id: 2 });
    expect(res.status).toBe(400);
    const { rows } = await pool.query('SELECT user_id FROM applications WHERE id = $1', [created.body.id]);
    expect(rows[0].user_id).toBe(1);
  });
});
