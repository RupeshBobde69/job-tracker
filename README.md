# Job Tracker

A job application tracker built to show a full test pyramid: unit tests, API tests, end-to-end tests and CI that blocks broken changes.

**Status:** week 2 of 3 done. API, login, web UI, AI skill gap check, unit, API and end-to-end tests, and CI.

## What it does

- Create an account and log in (passwords hashed with bcrypt, JWT sessions)
- Add job applications with company, role, date applied and notes
- Move each one through `wishlist → applied → interview → offer / rejected`
- Each user only ever sees their own applications
- **Skill gap check (AI):** paste a job description and your skills; OpenAI returns the skills you already have, the ones you're missing (must-have or nice-to-have), and a free way to learn each

## Tech

| Layer | Tools |
| --- | --- |
| API | Node 22, TypeScript, Express, PostgreSQL |
| Web | Next.js (App Router), React |
| AI | OpenAI Responses API with Structured Outputs (JSON schema), model `gpt-6-luna` by default |
| Tests | Vitest, Supertest, coverage with v8 |
| CI | GitHub Actions with a Postgres service container |

## Testing

| Level | Where | What it covers |
| --- | --- | --- |
| Unit | `server/test/unit` | Input validation: required fields, dates (including leap days), status values, partial updates |
| API | `server/test/api` | Every endpoint against a real Postgres: auth, CRUD, 400/401/404/409 errors, one user can't touch another's data |
| End-to-end | `e2e/tests` | Playwright in a real browser against the real API and database: sign up, log in/out, sessions, add/update/delete, required fields, wrong password, duplicate email, data isolation between users, tampered tokens |
| Load | coming in week 3 | k6 |

CI runs type checks, all tests and a coverage gate (80% lines) on every push and pull request. A drop below the threshold fails the build. The E2E job uploads the Playwright HTML report (with traces for failures) as a build artifact.

## Run it locally

Needs Node 22 and PostgreSQL.

```bash
# API
cd server
npm install
createdb jobtracker && createdb jobtracker_test
DATABASE_URL=postgres://postgres:postgres@localhost:5432/jobtracker OPENAI_API_KEY=sk-... npm run dev   # http://localhost:3000 (the AI check returns 503 without a key)
npm test                                                                         # uses jobtracker_test

# End-to-end tests (starts the API and web app itself; needs a jobtracker_e2e database)
cd e2e
npm install && npx playwright install chromium
npx playwright test

# Web (second terminal)
cd web
npm install
npm run dev                                                                      # http://localhost:3001 (set API_URL if the API is not on :3000)
```

## Roadmap

- [x] Week 1: API, auth, web UI, unit + API tests, CI
- [x] Week 2a: Playwright end-to-end tests
- [x] Week 2b: AI feature (paste a job description, see your skill gaps)
- [ ] Week 3: contract tests (Pact), load test (k6), Docker, deploy to a live URL

## Design decisions

- **Real Postgres in API tests, not mocks.** The tests catch SQL and constraint bugs that mocks would hide.
- **Validation in one plain module.** Easy to unit test without a server or database.
- **No real AI calls in tests.** API tests replace the OpenAI SDK with a fake and cover good answers, broken JSON, missing key and network errors. E2E tests stub the browser's request. Tests stay free, fast and deterministic.
- **Structured Outputs, not free text.** The model must answer in a fixed JSON schema, so the UI never has to parse prose.
- **One fresh user per E2E test.** Tests run in parallel with no shared state or database resets, so they can't leak into each other.
- **404, not 403, for other users' applications.** Doesn't reveal that the id exists.
