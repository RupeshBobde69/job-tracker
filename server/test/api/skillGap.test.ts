import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';

// No real OpenAI calls in tests: the SDK is replaced by a fake whose answer each test sets.
const create = vi.fn();
vi.mock('openai', () => ({ default: class { responses = { create }; } }));

const { app } = await import('../../src/app.js');
const { pool, initDb } = await import('../../src/db.js');

const JD = 'We are hiring a QA intern who knows Playwright, TypeScript, REST APIs, Postman and SQL basics.';
let token: string;

beforeAll(async () => {
  await initDb();
  await pool.query('TRUNCATE users, applications RESTART IDENTITY CASCADE');
  const res = await request(app).post('/auth/register').send({ email: 'gap@example.com', password: 'password123' });
  token = res.body.token;
});
beforeEach(async () => {
  await pool.query('TRUNCATE rate_limits');
  create.mockReset();
  process.env.OPENAI_API_KEY = 'test-key';
});
afterAll(() => pool.end());

const post = (body: object) => request(app).post('/skill-gap').set('Authorization', `Bearer ${token}`).send(body);

describe('POST /skill-gap', () => {
  it('returns the structured result from the model', async () => {
    const result = {
      summary: 'Good fit on APIs, missing Playwright.',
      matched: ['REST APIs', 'SQL'],
      missing: [{ skill: 'Playwright', importance: 'must-have', how_to_learn: 'Do the official Playwright tutorial.' }],
    };
    create.mockResolvedValue({ output_text: JSON.stringify(result) });

    const res = await post({ job_description: JD, skills: 'Java, SQL, Postman, REST APIs' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(result);

    const sent = create.mock.calls[0][0];
    expect(sent.text.format).toMatchObject({ type: 'json_schema', strict: true });
    expect(sent.input).toContain(JD);
  });

  it.each([
    ['one user', 10, "SELECT 'ai:' || id FROM users"],
    ['everyone together', 50, "SELECT 'ai:total'"],
  ])('stops calling the model at the daily limit for %s', async (_who, max, keyQuery) => {
    create.mockResolvedValue({ output_text: JSON.stringify({ summary: 'ok', matched: [], missing: [] }) });
    await pool.query(
      `INSERT INTO rate_limits (key, hits, resets_at) VALUES ((${keyQuery}), $1, now() + interval '1 hour')`,
      [max - 1],
    );
    const body = { job_description: JD, skills: 'SQL' };
    expect((await post(body)).status).toBe(200);
    expect((await post(body)).status).toBe(429);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('requires login', async () => {
    expect((await request(app).post('/skill-gap').send({})).status).toBe(401);
  });

  it('rejects bad input without calling the model', async () => {
    const res = await post({ job_description: 'too short', skills: '' });
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 503 when no API key is configured', async () => {
    delete process.env.OPENAI_API_KEY;
    const res = await post({ job_description: JD, skills: 'Java' });
    expect(res.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 502 when the model answer is not usable JSON', async () => {
    create.mockResolvedValue({ output_text: 'Sorry, I cannot help with that.' });
    expect((await post({ job_description: JD, skills: 'Java' })).status).toBe(502);
  });

  it('returns 500 (not a crash) when the OpenAI call itself fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    create.mockRejectedValue(new Error('network down'));
    expect((await post({ job_description: JD, skills: 'Java' })).status).toBe(500);
  });
});
