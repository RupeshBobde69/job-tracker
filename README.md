# Job Tracker

A job application tracker built to show a full test pyramid: unit, API, contract, end-to-end and load tests, and CI that blocks broken changes.

**Status:** week 3 of 3 in progress. Everything runs in Docker with one command, and all five kinds of test run in CI. Next: a live URL.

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
| Tests | Vitest, Supertest, Pact, Playwright, k6, coverage with v8 |
| Running it | Docker Compose locally, Vercel + Neon Postgres online |
| CI | GitHub Actions with a Postgres service container |

## Testing

| Level | Where | What it covers |
| --- | --- | --- |
| Unit | `server/test/unit` | Input validation: required fields, dates (including leap days), status values, partial updates |
| API | `server/test/api` | Every endpoint against a real Postgres: auth, CRUD, 400/401/404/409 errors, one user can't touch another's data |
| End-to-end | `e2e/tests` | Playwright in a real browser against the real API and database: sign up, log in/out, sessions, add/update/delete, required fields, wrong password, duplicate email, data isolation between users, tampered tokens |
| Contract | `web/test`, `server/test/contract` | Pact. The web app's tests write down every request it makes and what it needs back, in `pacts/`. The API's tests then replay that file against the real API |
| Load | `load/applications.js` | k6. 20 users at once list, add, update and delete applications. Fails if 1% of requests fail or the slowest 5% take over 300 ms |

CI runs type checks, all tests and a coverage gate (80% lines) on every push and pull request. A drop below the threshold fails the build. The E2E job uploads the Playwright HTML report (with traces for failures) as a build artifact.

## Run it with Docker

Needs only Docker.

```bash
cp .env.example .env          # then open .env and set JWT_SECRET to any long random string
docker compose up --build     # http://localhost:3001
docker compose run --rm k6    # load test, about 40 seconds
```

## Run it without Docker

Needs Node 22 and PostgreSQL.

```bash
# API
cd server
npm install
createdb jobtracker && createdb jobtracker_test
DATABASE_URL=postgres://postgres:postgres@localhost:5432/jobtracker OPENAI_API_KEY=sk-... npm run dev   # http://localhost:3000 (the AI check returns 503 without a key)
npm test                                                                         # unit, API and contract tests; uses jobtracker_test

# End-to-end tests (starts the API and web app itself; needs a jobtracker_e2e database)
cd e2e
npm install && npx playwright install chromium
npx playwright test

# Web (second terminal)
cd web
npm install
npm run dev                                                                      # http://localhost:3001 (set API_URL if the API is not on :3000)
npm run test:contract                                                            # run after changing an API call; commit the updated pacts/ file
```

## Deploy it (Vercel + Neon)

One Vercel project runs both parts. `vercel.json` sends `/api/*` to the Express API and everything else to the Next.js app. It uses Vercel Services, which is in beta.

1. In Vercel, import this repository and keep the root directory as the repository root.
2. Before the first deploy, add `JWT_SECRET` (a long random string) and, for the AI check, `OPENAI_API_KEY`.
3. Install [Neon from the Vercel Marketplace](https://vercel.com/marketplace/neon) and connect it to the project. That adds `DATABASE_URL`.
4. Redeploy, because new variables only reach new deployments. The API creates its tables when it starts.

## Roadmap

- [x] Week 1: API, auth, web UI, unit + API tests, CI
- [x] Week 2a: Playwright end-to-end tests
- [x] Week 2b: AI feature (paste a job description, see your skill gaps)
- [x] Week 3a: Docker, load test (k6), contract tests (Pact)
- [x] Week 3b: rate limits and Vercel setup
- [ ] Live URL

## Design decisions

- **Real Postgres in API tests, not mocks.** The tests catch SQL and constraint bugs that mocks would hide.
- **Validation in one plain module.** Easy to unit test without a server or database.
- **No real AI calls in tests.** API tests replace the OpenAI SDK with a fake and cover good answers, broken JSON, missing key and network errors. E2E tests stub the browser's request. Tests stay free, fast and deterministic.
- **Structured Outputs, not free text.** The model must answer in a fixed JSON schema, so the UI never has to parse prose.
- **Contract tests as well as end-to-end tests.** If someone renames a field in the API, the contract test names the exact field in about a second. A browser test would only show that a page looks wrong.
- **Sign-up is left out of the load test numbers.** Password hashing is slow on purpose, so it would hide how fast the rest of the API is.
- **One fresh user per E2E test.** Tests run in parallel with no shared state or database resets, so they can't leak into each other.
- **Rate limits live in Postgres.** Online, the API can run as several copies that share no memory, so a counter in memory would miss requests. 10 wrong logins from one address block it for up to 15 minutes. AI checks stop at 10 per user and 50 in total per day, so nobody can run up the OpenAI bill.
- **404, not 403, for other users' applications.** Doesn't reveal that the id exists.
