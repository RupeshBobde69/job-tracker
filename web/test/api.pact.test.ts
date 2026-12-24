import path from 'node:path';
import { PactV3, MatchersV3 } from '@pact-foundation/pact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type Application, type SkillGap } from '../app/api';

// Writes down what the web app needs from the API, in pacts/. The API's own tests then check it delivers that.
const pact = new PactV3({
  consumer: 'job-tracker-web',
  provider: 'job-tracker-api',
  dir: path.resolve(import.meta.dirname, '../../pacts'),
  logLevel: 'error',
});
// Pact's regex must match the whole value, not just part of it.
const { eachLike, integer, like, regex, string } = MatchersV3;

const TOKEN = 'contract-token';
const json = { 'Content-Type': 'application/json' };
const authed = { ...json, Authorization: regex(/^Bearer .+$/, `Bearer ${TOKEN}`) };
const jsonResponse = { 'Content-Type': regex(/^application\/json.*$/, 'application/json; charset=utf-8') };
const application = {
  id: integer(1),
  company: string('Acme'),
  role: string('QA Intern'),
  status: regex(/^(wishlist|applied|interview|offer|rejected)$/, 'applied'),
  applied_on: regex(/^\d{4}-\d{2}-\d{2}$/, '2026-12-18'),
  notes: string(''),
};

// The app calls /api/*, and Next.js forwards that to the API without the /api part. This does the same.
function sendTo(serverUrl: string) {
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => realFetch(serverUrl + url.replace(/^\/api/, ''), init));
}
afterEach(() => vi.unstubAllGlobals());

describe('what the web app needs from the API', () => {
  it('logs in and gets a token', () =>
    pact
      .given('a user asha@example.com exists')
      .uponReceiving('a login with the right password')
      .withRequest({
        method: 'POST',
        path: '/auth/login',
        headers: json,
        body: { email: 'asha@example.com', password: 'password123' },
      })
      .willRespondWith({ status: 200, headers: jsonResponse, body: { token: string('some.jwt.token') } })
      .executeTest(async (server) => {
        sendTo(server.url);
        const body = JSON.stringify({ email: 'asha@example.com', password: 'password123' });
        const res = await api<{ token: string }>('/auth/login', null, { method: 'POST', body });
        expect(res.token).toBe('some.jwt.token');
      }));

  it('shows the error text when the login is wrong', () =>
    pact
      .given('a user asha@example.com exists')
      .uponReceiving('a login with the wrong password')
      .withRequest({
        method: 'POST',
        path: '/auth/login',
        headers: json,
        body: { email: 'asha@example.com', password: 'not-the-password' },
      })
      .willRespondWith({ status: 401, headers: jsonResponse, body: { error: 'wrong email or password' } })
      .executeTest(async (server) => {
        sendTo(server.url);
        const body = JSON.stringify({ email: 'asha@example.com', password: 'not-the-password' });
        await expect(api('/auth/login', null, { method: 'POST', body })).rejects.toThrow('wrong email or password');
      }));

  it('logs the user out when the token is bad', () =>
    pact
      .given('the user is logged in')
      .uponReceiving('a request for the list with a bad token')
      .withRequest({ method: 'GET', path: '/applications', headers: { Authorization: 'Bearer bad-token' } })
      // JobTracker.tsx looks for the word "token" in this message to decide to log out.
      .willRespondWith({ status: 401, headers: jsonResponse, body: { error: regex(/^.*token.*$/, 'missing or invalid token') } })
      .executeTest(async (server) => {
        sendTo(server.url);
        await expect(api('/applications', 'bad-token')).rejects.toThrow('token');
      }));

  it('lists applications', () =>
    pact
      .given('the user has an application with id 1')
      .uponReceiving('a request for the list')
      .withRequest({ method: 'GET', path: '/applications', headers: authed })
      .willRespondWith({ status: 200, headers: jsonResponse, body: eachLike(application) })
      .executeTest(async (server) => {
        sendTo(server.url);
        const [first] = await api<Application[]>('/applications', TOKEN);
        expect(first).toMatchObject({ id: 1, company: 'Acme', applied_on: '2026-12-18' });
      }));

  it('adds an application', () =>
    pact
      .given('the user is logged in')
      .uponReceiving('a new application')
      .withRequest({
        method: 'POST',
        path: '/applications',
        headers: authed,
        body: { company: 'Acme', role: 'QA Intern', applied_on: '2026-12-18' },
      })
      .willRespondWith({ status: 201, headers: jsonResponse, body: application })
      .executeTest(async (server) => {
        sendTo(server.url);
        const body = JSON.stringify({ company: 'Acme', role: 'QA Intern', applied_on: '2026-12-18' });
        expect((await api<Application>('/applications', TOKEN, { method: 'POST', body })).id).toBe(1);
      }));

  it('changes a status', () =>
    pact
      .given('the user has an application with id 1')
      .uponReceiving('a status change')
      .withRequest({ method: 'PATCH', path: '/applications/1', headers: authed, body: { status: 'interview' } })
      .willRespondWith({ status: 200, headers: jsonResponse, body: { ...application, status: 'interview' } })
      .executeTest(async (server) => {
        sendTo(server.url);
        const body = JSON.stringify({ status: 'interview' });
        expect((await api<Application>('/applications/1', TOKEN, { method: 'PATCH', body })).status).toBe('interview');
      }));

  it('deletes an application', () =>
    pact
      .given('the user has an application with id 1')
      .uponReceiving('a delete')
      .withRequest({ method: 'DELETE', path: '/applications/1', headers: authed })
      .willRespondWith({ status: 204 })
      .executeTest(async (server) => {
        sendTo(server.url);
        expect(await api('/applications/1', TOKEN, { method: 'DELETE' })).toBeUndefined();
      }));

  it('gets a skill gap result', () =>
    pact
      .given('the user is logged in and the AI answers')
      .uponReceiving('a skill gap check')
      .withRequest({
        method: 'POST',
        path: '/skill-gap',
        headers: authed,
        body: { job_description: like('We need a QA intern who knows Playwright, REST APIs and SQL.'), skills: like('SQL') },
      })
      .willRespondWith({
        status: 200,
        headers: jsonResponse,
        body: {
          summary: string('Good start, learn Playwright next.'),
          matched: eachLike('SQL'),
          missing: eachLike({
            skill: string('Playwright'),
            importance: regex(/^(must-have|nice-to-have)$/, 'must-have'),
            how_to_learn: string('Do the official tutorial.'),
          }),
        },
      })
      .executeTest(async (server) => {
        sendTo(server.url);
        const body = JSON.stringify({
          job_description: 'We need a QA intern who knows Playwright, REST APIs and SQL.',
          skills: 'SQL',
        });
        const res = await api<SkillGap>('/skill-gap', TOKEN, { method: 'POST', body });
        expect(res.missing[0].skill).toBe('Playwright');
      }));
});
