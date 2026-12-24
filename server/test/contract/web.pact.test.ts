import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Verifier } from '@pact-foundation/pact';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, it, vi } from 'vitest';

const answer = {
  summary: 'Good start, learn Playwright next.',
  matched: ['SQL'],
  missing: [{ skill: 'Playwright', importance: 'must-have', how_to_learn: 'Do the official tutorial.' }],
};
// No real OpenAI calls: the SDK is replaced by a fake with a fixed answer.
vi.mock('openai', () => ({
  default: class {
    responses = { create: async () => ({ output_text: JSON.stringify(answer) }) };
  },
}));

const { app } = await import('../../src/app.js');
const { pool, initDb } = await import('../../src/db.js');
const { signToken } = await import('../../src/auth.js');

const server = app.listen(0);
beforeAll(initDb);
afterAll(async () => {
  server.close();
  await pool.end();
});

// The token in the pact file is a placeholder, so each check swaps in a real one for this user.
let userId: number;
async function resetUser() {
  await pool.query('TRUNCATE users, applications RESTART IDENTITY CASCADE');
  const { rows } = await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [
    'asha@example.com',
    await bcrypt.hash('password123', 4),
  ]);
  userId = rows[0].id;
}

it('the API delivers everything the web app needs', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  await new Verifier({
    provider: 'job-tracker-api',
    providerBaseUrl: `http://localhost:${(server.address() as AddressInfo).port}`,
    pactUrls: [path.resolve(import.meta.dirname, '../../../pacts/job-tracker-web-job-tracker-api.json')],
    logLevel: 'warn',
    stateHandlers: {
      'a user asha@example.com exists': resetUser,
      'the user is logged in': resetUser,
      'the user is logged in and the AI answers': resetUser,
      'the user has an application with id 1': async () => {
        await resetUser();
        await pool.query(
          "INSERT INTO applications (user_id, company, role, applied_on) VALUES ($1, 'Acme', 'QA Intern', '2026-12-18')",
          [userId],
        );
      },
    },
    requestFilter: (req, _res, next) => {
      if (req.headers.authorization === 'Bearer contract-token') req.headers.authorization = `Bearer ${signToken(userId)}`;
      next();
    },
  }).verifyProvider();
}, 30_000);
