# Job Tracker

A job application tracker built to show a full test pyramid: unit tests, API tests, end-to-end tests and CI that blocks broken changes.

**Status:** week 1 of 3. API, login, a basic web UI, unit and API tests, and CI are done.

## What it does

- Create an account and log in (passwords hashed with bcrypt, JWT sessions)
- Add job applications with company, role, date applied and notes
- Move each one through `wishlist → applied → interview → offer / rejected`
- Each user only ever sees their own applications

## Tech

| Layer | Tools |
| --- | --- |
| API | Node 22, TypeScript, Express, PostgreSQL |
| Web | Next.js (App Router), React |
| Tests | Vitest, Supertest, coverage with v8 |
| CI | GitHub Actions with a Postgres service container |

## Testing

| Level | Where | What it covers |
| --- | --- | --- |
| Unit | `server/test/unit` | Input validation: required fields, dates (including leap days), status values, partial updates |
| API | `server/test/api` | Every endpoint against a real Postgres: auth, CRUD, 400/401/404/409 errors, one user can't touch another's data |
| End-to-end | coming in week 2 | Playwright tests through the browser |
| Load | coming in week 3 | k6 |

CI runs type checks, all tests and a coverage gate (80% lines) on every push and pull request. A drop below the threshold fails the build.

## Run it locally

Needs Node 22 and PostgreSQL.

```bash
# API
cd server
npm install
createdb jobtracker && createdb jobtracker_test
DATABASE_URL=postgres://postgres:postgres@localhost:5432/jobtracker npm run dev   # http://localhost:3000
npm test                                                                         # uses jobtracker_test

# Web (second terminal)
cd web
npm install
npm run dev                                                                      # http://localhost:3001 (set API_URL if the API is not on :3000)
```

## Roadmap

- [x] Week 1: API, auth, web UI, unit + API tests, CI
- [ ] Week 2: Playwright end-to-end tests, AI feature (paste a job description, see your skill gaps)
- [ ] Week 3: contract tests (Pact), load test (k6), Docker, deploy to a live URL

## Design decisions

- **Real Postgres in API tests, not mocks.** The tests catch SQL and constraint bugs that mocks would hide.
- **Validation in one plain module.** Easy to unit test without a server or database.
- **404, not 403, for other users' applications.** Doesn't reveal that the id exists.
