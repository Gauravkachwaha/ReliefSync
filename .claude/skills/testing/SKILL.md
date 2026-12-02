---
name: testing
description: Testing and validation for ReliefSync AI — verifying changes today (syntax checks, lint/build, manual API and UI checks) and building the missing automated test suites for the Express backend, FastAPI AI-Service and React frontend, prioritising auth, tenant isolation, concurrency, idempotency and AI-safety fallbacks.
---

# Testing — ReliefSync AI

Read `CLAUDE.md` first. **Current state:** there is no automated test suite or CI in any of the three services. Report exactly what you verified, and never claim tests passed when none ran.

## 1. Validation available today (run for every change)

| Area | Command | Catches |
| :--- | :--- | :--- |
| Backend | `node --check path/to/file.js` (each changed file) | Syntax errors |
| AI-Service | `cd AI-Service && .venv/bin/python -m py_compile path/to/file.py` | Syntax errors |
| Frontend | `cd Frontend && npm run lint && npm run build` | Rules-of-hooks violations, lint, build and import errors |
| Runtime | `curl localhost:5000/api/health` and `/api/health/ai-service` | Startup, DB connection, AI connectivity |

**Manual endpoint checks** (when MongoDB, Redis and the services are running; seed data with `node scripts/createDemoData.js` and `createSuperAdmin.js`):
```bash
TOKEN=$(curl -s -X POST localhost:5000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"<demo email>","password":"<demo password>"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.token')
curl -s localhost:5000/api/ngo/case-offers -H "Authorization: Bearer $TOKEN"
```
Cover success, 400 (bad input), 401 (no token), 403 (wrong role or other NGO) and 409 (lost race) for every changed endpoint. Use demo credentials from the seed scripts. Never use or print real credentials from `.env`.

**Frontend:** check visual and behavioural changes in a browser (see `frontend-design` §9) across the loading, empty, error and success states.

## 2. Building the automated suites (roadmap priority #1)

Introduce each harness in its own commits (`build(deps): add vitest…`, `test(...): …`). Keep the default tooling lightweight and explain each new dependency to the user.

### Backend (Node ESM, Express 5, Mongoose 9)
- **Recommended:** `vitest` (native ESM) + `supertest` + `mongodb-memory-server` (use a **replica-set** memory server if transactions are ever introduced). Add `"test": "vitest run"` to `Backend/package.json`.
- `server.js` currently calls `app.listen` at import and uses top-level `await import(...)`. To test HTTP routes, first make a small, separate `refactor(backend): export app from app.js` commit that splits app creation from startup, preserving behaviour.
- Mock external dependencies: `aiService` (axios to FastAPI), the OpenAI-backed paths, `emailService`/nodemailer, and Redis. Run Redis-dependent tests against an in-memory fake, or test the fail-open behaviour by simulating connection errors.
- Put tests in `Backend/tests/` (`unit/`, `integration/`) or alongside as `*.test.js`. Pick one convention and keep it.

### AI-Service (FastAPI)
- `pytest` + FastAPI `TestClient` (httpx). Put them in `AI-Service/tests/` and add them to a `requirements-dev.txt`.
- **Never load real models in unit tests.** Monkeypatch the service singletons (`spam_model_service`, `embedding_model_service`, `complaint_classifier_service`, `openai_extraction_service`) and the Redis client.
- Test the service-key auth (missing, wrong or correct key), Pydantic bounds, `*_ENABLED=false` behaviour, the OpenAI-unavailable fallback (`processing_mode`) and cache fail-open.

### Frontend
- `vitest` + `@testing-library/react` + `jsdom` for primitives, hooks and critical flows. Mock `services/api.js`.
- Priorities: the `RequireRole` redirects, the `api.js` refresh-token retry (single-flight, and logout on failure), the report-complaint form validation and its tracking-token display, and accessible labelling of `components/ui` fields.

## 3. What to test first (highest risk)

1. **Auth:** login, access-token expiry, refresh rotation, refresh-token replay rejection, logout, inactive users.
2. **Authorization and tenant isolation:** role guards on every router; NGO A cannot read or act on NGO B's offers, volunteers, needs or assignments.
3. **Concurrency:** two simultaneous accepts of the same `NgoCaseOffer` or complaint → exactly one wins and the other gets 409. Same for `VolunteerOffer` seats (use `Promise.all`).
4. **Duplicates:** concurrent identical submissions → one claim through the fingerprint (`SET NX EX`), plus the DB fallback when Redis is down. Semantic duplicates above and below the threshold.
5. **Idempotency:** re-running offer-expiry, redispatch, notification-requeue and escalation sweeps creates no duplicate offers, notifications or escalations.
6. **AI-safety policy:** emergency language is never auto-blocked by the ML spam score, severity is never auto-downgraded, the ML audit fields are persisted, and only verified NGOs are routed to.
7. **Degraded dependencies:** AI-service timeouts or 5xx and Redis outages lead to the documented fallback or 503 and never corrupt state.
8. **Public tracking:** a wrong token fails, the raw token is never stored, and the rate limits apply.

## 4. Test-writing rules

- Use isolated, disposable data and never point tests at a real `MONGO_URL` or Redis. Guard against it (for example refuse to run when `NODE_ENV=production`).
- Use the Arrange/Act/Assert pattern, one behaviour per test, and names that describe the behaviour (`rejects second NGO accepting an already-claimed case`).
- Make tests deterministic: no real network, fake timers for expiry and countdowns, seeded randomness.
- Assert the response envelope and status codes *and* the resulting DB state.
- A bug fix should come with a regression test once the harness exists, ideally the test first, committed separately as `test(scope): …`.
- When CI is added later (roadmap #2), it runs exactly these commands, documented in `CLAUDE.md`.

## 5. Reporting

Finish with a short table of what ran, what passed or failed (with output for failures) and what was not verified and why.
