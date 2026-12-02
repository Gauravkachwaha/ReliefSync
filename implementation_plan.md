# ReliefSync AI — Implementation Plan

> **Status:** Draft for review. **Nothing in this plan has been implemented.**
> **Source of requirements:** `BACKEND_IMPROVEMENT_ROADMAP.md`, sections 1–15 plus "Later: continuous deployment". There is no `changes.md` in the repository, so the roadmap is treated as the change specification.
> **Governing docs:** `CLAUDE.md` and `.claude/skills/*` (planning, backend-engineering, frontend-design, implementation, testing, code-review, git-management).
> **Prepared:** 2026-12-02 on the current branch (`main`). No branches will be created and nothing will be pushed without explicit approval.

---

## Contents

1. [How to read this plan](#1-how-to-read-this-plan)
2. [Decisions needed before implementation](#2-decisions-needed-before-implementation)
3. [Baseline: verified findings in the current codebase](#3-baseline-verified-findings-in-the-current-codebase)
4. [Cross-cutting architectural decisions](#4-cross-cutting-architectural-decisions)
5. [Requirement-by-requirement analysis](#5-requirement-by-requirement-analysis)
6. [Frontend design specification](#6-frontend-design-specification)
7. [Phase-wise implementation strategy and commit checkpoints](#7-phase-wise-implementation-strategy-and-commit-checkpoints)
8. [Testing and validation strategy](#8-testing-and-validation-strategy)
9. [Risks, conflicts and regression watch-list](#9-risks-conflicts-and-regression-watch-list)
10. [Explicitly out of scope](#10-explicitly-out-of-scope)

---

## 1. How to read this plan

- Each roadmap item is labelled **R1–R15** (matching the roadmap section numbers), plus **R-CD** for continuous deployment.
- Each engineering task has an ID (`T<phase>.<n>`) and maps to **one local Conventional Commit**. Every task is independently verifiable and leaves the application building and running.
- Severity labels for findings: **Critical** (security or data integrity, or a broken core flow), **High**, **Medium** and **Low**.
- The plan contains **about 165 planned commits**. The *core scope* (Phases 0–13) is about 137 commits, well above the 50-commit target. Product features (Phase 14) are a separate, optional tranche gated on your approval. Commit counts are estimates: a task is merged or dropped rather than padded if it turns out smaller than expected.
- Bugs discovered while implementing get their own `fix(...)` commits with a regression test. They are not pre-counted.

---

## 2. Decisions needed before implementation

Each item has a recommendation. Approving the plan "as recommended" accepts all of them.

| # | Decision | Options | Recommendation |
| :--- | :--- | :--- | :--- |
| **D1** | **Line endings.** About 103 tracked files are CRLF in the working tree (content-identical to HEAD). Nearly every task touches one of them, so each first touch would commit a whole-file EOL change. | A) Add `.gitattributes` (`* text=auto eol=lf`) and make **one** sanctioned normalisation commit. B) Commit files as CRLF when touched. C) Leave it and accept noisy diffs. | **A.** This is the only option that keeps every later diff reviewable. It is a deliberate repository-configuration change, not artificial churn. Requires your explicit approval because `CLAUDE.md` §1.1 forbids it otherwise. |
| **D2** | **NGO verification default.** `NGO.verificationStatus` defaults to `"VERIFIED"`, contradicting its own comment and the "only verified NGOs are routed" invariant. | A) Self-registered NGOs default to `PENDING`, and seed scripts set `VERIFIED` explicitly. B) Keep auto-verify for demos. | **A.** Without it, the super admin verification queue is meaningless and anyone can receive emergency cases. |
| **D3** | **Scope.** | A) Core: Phases 0–13 (tests, CI, Docker, validation, OpenAPI, observability, pagination, reliability, full frontend redesign). B) Core plus Phase 14 product features (R9–R13). | **A first, then a review checkpoint before B.** Product features are valuable but large. The roadmap itself says to choose them after the foundations are in place. |
| **D4** | **UI typography.** | A) Keep Fraunces for display; replace Inter with **IBM Plex Sans + IBM Plex Sans Devanagari + IBM Plex Mono**, self-hosted. B) Keep Fraunces + Inter. | **A.** See §6.2. It gives Hindi coverage, a less generic UI voice, and monospace IDs and timestamps. Requires updating the font rule in `CLAUDE.md` and the `frontend-design` skill. |
| **D5** | **Request validation library.** | A) `zod`, a single small dependency. B) Hand-rolled validators. | **A.** It provides consistent schemas, field-level errors, and reuse in OpenAPI alignment tests. |
| **D6** | **Structured logging.** | A) `pino` + `pino-http`. B) A custom JSON logger. | **A.** Fast, with built-in redaction paths and widely understood. |
| **D7** | **Demo login buttons** (they currently ship the super-admin password in the production bundle). | A) Show them only when `VITE_SHOW_DEMO_LOGINS=true`, and never include the super-admin credentials. B) Remove them entirely. | **A.** This keeps the demo experience locally without leaking credentials. |
| **D8** | **SMS/WhatsApp provider** (R12). | Twilio, MSG91, Gupshup, or defer. | **Defer the provider.** Build the provider interface plus a console/mock adapter, and pick a vendor once accounts and costs are known. |
| **D9** | **End-to-end tests.** | A) Playwright using the installed system Chrome (`channel: "chrome"`, no browser download). B) No E2E yet. | **A**, limited to a handful of smoke flows. |
| **D10** | **Repo-wide formatting** (roadmap R2 asks for formatting checks). | A) Add Prettier and reformat everything. B) Lint only now, and add formatting later in a single dedicated commit. | **B.** A repo-wide reformat would rewrite about 150 files and bury the real changes. ESLint, ruff and oxlint cover correctness now. |
| **D11** | **Ordering deviation.** The roadmap lists OpenAPI (R4) before validation (R5). | — | Implement **R5 before R4**, so the API docs describe the final validated contracts rather than being written twice. |

---

## 3. Baseline: verified findings in the current codebase

All of these were confirmed by reading the code.

| ID | Severity | Finding | Location |
| :--- | :--- | :--- | :--- |
| F1 | **Critical** | Demo credentials, **including the super-admin password**, are hard-coded in the login page and compiled into the production bundle. | `Frontend/src/pages/public/Login.jsx:8-11` |
| F2 | **Critical** | `verificationStatus` defaults to `"VERIFIED"`, so every self-registered NGO is immediately eligible for emergency routing. `scripts/verifyAllNgos.js` bulk-verifies. | `Backend/src/models/NGO.js:28-32` |
| F3 | **Critical** | Mass assignment: `registerNgo` passes `req.body.ngo` straight to `NGO.create` and spreads `req.body.admin` into `User.create`. A client can set `verificationStatus`, `createdBy`, capacity and other fields. | `Backend/src/services/authService.js` (`registerNgo`), `controllers/authController.js` |
| F4 | High | NGO registration is not atomic. If admin creation fails (for example a duplicate email, error 11000), the NGO is orphaned and the client gets a 500. "NGO already exists" is thrown without a `status`, so it also becomes a 500. | `authService.registerNgo` |
| F5 | High | The guest tracking token is sent as a **query string** (`?token=`), and `morgan("dev")` logs full URLs, so secrets end up in server logs and proxy logs. | `Frontend/src/services/api.js` (`trackComplaint`), `Backend/server.js:42` |
| F6 | High | `errorMiddleware` returns `err.message` for every error, including unexpected 500s (internal details leak). It has no mapping for 11000, CastError or multer errors. `authController` duplicates its own error handling. | `Backend/src/middlewares/errorMiddleware.js`, `controllers/authController.js` |
| F7 | High | `JWT_REFRESH_SECRET` silently falls back to `JWT_SECRET`. There is no startup validation of required env vars. `connectDB` calls `process.exit` internally. | `services/authService.js:7-8`, `config/db.js` |
| F8 | Medium | **Import-time env reads**: `aiService.js` and `authService.js` read `process.env` at module load. This only works because `server.js` calls `dotenv.config()` *before* its dynamic `await import(...)` calls. Any refactor to static imports must load `dotenv/config` first, or the JWT secret and AI URL become `undefined`. | `server.js`, `services/aiService.js:5-10`, `services/authService.js:7` |
| F9 | Medium | No pagination on volunteers, needs, reports, assignments, NGO queues, the spam queue or escalations. Audit logs are a fixed `limit(30)` with no paging. | `controllers/*`, `superAdminController.js:198-221` |
| F10 | Medium | Health is liveness only. There is no readiness check (Mongo, Redis, AI) and no graceful API shutdown. Workers do have SIGINT/SIGTERM handling. | `routes/health.js`, `server.js` |
| F11 | Low | `verify_service_key` is duplicated in `main.py` and four routers, with slightly different implementations. | `AI-Service/main.py`, `AI-Service/routes/*.py` |
| F12 | **Critical (UX)** | **The app shells have no navigation below 768px.** `Sidebar` is `hidden md:flex` and nothing replaces it, so NGO, volunteer and admin users on phones cannot move between pages. | `components/ui/Sidebar.jsx:6`, `layouts/*AppLayout.jsx` |
| F13 | High (a11y) | White text on the terracotta `primary` colour is about **3.0:1**, failing WCAG AA for normal text. Affects the accent `Button` and the landing CTA. | `styles/index.css` `--color-primary`, `Button.jsx`, `Landing.jsx` |
| F14 | High (a11y) | `Modal` has no focus trap, no Esc handling and no `role="dialog"`/`aria-modal`. `Toast` has no `aria-live`. Icon-only buttons (logout, close, dismiss) have no `aria-label`. `Label` is not associated with its input. `Card onClick` renders a clickable `<div>`. | `components/ui/{Modal,Toast,Topbar,Field,Card}.jsx` |
| F15 | Medium | No `<table>` anywhere: every list (rosters, queues, audit logs) is rendered as stacked cards, which hurts scan-ability on desktop. | `pages/**` |
| F16 | Medium | Google Fonts is loaded with a render-blocking CSS `@import` (a third-party request on every visit). There is no route-level code splitting. | `styles/index.css:1`, `app/routes.jsx` |
| F17 | Medium | Live queues don't refresh: `refetchOnWindowFocus: false` and no `refetchInterval`, so case offers with countdowns go stale. | `app/App.jsx`, `hooks/api/*` |
| F18 | Medium | Fabricated fallback numbers: the landing page's average SLA assumes 60 minutes per NGO when the value is missing. The UI defaults capacity to 10 while the backend env default is 5 (to be confirmed against the schema default). | `Landing.jsx:80`, `ngo/Settings.jsx:32-34`, `admin/NgoVerification.jsx:71-75` |
| F19 | Low | Decorative noise conflicting with the design rules: radial-gradient glow and pulsing SVG in the hero, watermark icons in `StatCard`, `backdrop-blur` and `shadow-2xl` on modals and top bars, filler footer copy. | `Landing.jsx`, `Card.jsx`, `Modal.jsx`, `Topbar.jsx`, `PublicLayout.jsx` |
| F20 | — | No tests, CI, Docker or API docs exist (as the roadmap states). | — |

---

## 4. Cross-cutting architectural decisions

| ADR | Decision | Rationale |
| :--- | :--- | :--- |
| A1 | **Split `Backend/src/app.js` (app factory) from `server.js` (listen and shutdown).** `app.js` begins with `import "dotenv/config"` and uses static imports. | Enables supertest without opening ports, and fixes the import-order hazard in F8. |
| A2 | **Keep the response envelope backward compatible.** Lists keep `data: [...]` and gain a top-level `meta: { page, limit, total, hasNext }`. Errors keep `{ success: false, message }` and gain `code` and optional `errors: [{ path, message }]`. | The existing frontend keeps working at every intermediate commit, and the backend and frontend can be deployed independently. |
| A3 | **Validation lives in route-level middleware** (`validate({ body, params, query })`) using zod schemas co-located in `src/validators/<resource>.js`. Controllers receive parsed values on `req.valid`. | One consistent mechanism. Controllers shrink. Schemas can be cross-checked against OpenAPI. |
| A4 | **`AppError(status, code, message, errors?)` plus central mapping** in `errorMiddleware`: zod → 400 `VALIDATION_ERROR`, CastError → 400 `INVALID_ID`, 11000 → 409 `CONFLICT`, multer → 400/413, unknown → 500 `INTERNAL_ERROR` with a generic message and the full detail only in logs. | Stable, documented error codes, and no leaks. |
| A5 | **No MongoDB multi-document transactions.** Registration atomicity uses validation and pre-checks followed by a *compensating delete* of the NGO if admin creation fails. | Local and Docker Mongo may not be a replica set. This matches the codebase's existing "conditional update + recoverable ordering" approach. |
| A6 | **Pagination is opt-in by query but always bounded.** Without `page`, endpoints apply a safe default limit (100, so current screens don't visibly truncate). The cap is 100. The sort is stable (`<field>: -1, _id: -1`). | Bounded queries immediately, without breaking current screens. |
| A7 | **Observability stays in-process.** Use pino logs with `requestId`/`jobId` and a super-admin `system-health` endpoint (queue counts, failed jobs, oldest waiting job, AI latency and timeouts, stuck notifications). No Prometheus or Grafana stack. External alerting is documented as an uptime monitor polling readiness. | Avoids adding infrastructure for the sake of it, as the roadmap's final note asks. |
| A8 | **Health endpoints.** `/api/health` stays as-is (backward compatible with Render). Add `/api/health/live` (process up) and `/api/health/ready` (Mongo required, which is 503 if down; Redis and AI optional, reported as `degraded`). | Liveness and readiness are separated as R8 requires. |
| A9 | **Tracking token in a header.** `GET /public/complaints/:id` accepts `X-Tracking-Token`. Query `?token=` stays supported but deprecated, and the logger redacts it. | Removes the secret from URLs without breaking existing tracking links in emails. |
| A10 | **Frontend layering stays as-is:** page → `hooks/api` → `services/api.js`. New primitives go in `components/ui`, and domain components in `components/domain`. No UI framework, no CSS-in-JS and no chart library (small SVG charts instead). | Preserves the architecture and keeps the bundle lean. |
| A11 | **Live updates (Phase 14)** use Server-Sent Events, delivered with `fetch` streaming plus the `Authorization` header (no token in the URL). Workers publish to Redis pub/sub and API instances fan out. | No new dependency. Works with multiple API instances. Applies the same authorization as REST. |
| A12 | **Location (Phase 14)** uses GeoJSON `Point` with `2dsphere` indexes, all optional. Ranking adds a distance score only when both sides have coordinates; otherwise the existing text matching applies unchanged. | Graceful fallback with no regression for records that have no location. |

---

## 5. Requirement-by-requirement analysis

Each requirement below has the same structure: **Existing → Required modifications → Affected files → Dependencies and conflicts → Edge cases and regressions → Security and performance → Acceptance criteria → Tasks**.

### R1 — Automated tests (highest priority)

**Existing:** none. Package scripts have no `test`. `server.js` listens at import time.

**Required modifications**
1. App factory refactor (A1) so HTTP tests can import the app.
2. Backend harness: `vitest`, `supertest`, `mongodb-memory-server`. Global setup starts an in-memory mongod, sets test env vars (`NODE_ENV=test`, dummy JWT secrets, `BULLMQ_ENABLED=false`, `BACKEND_REDIS_CACHE_ENABLED=false` unless the test opts in), and **refuses to run if `MONGO_URL` points to a non-local host**.
3. Factories for users per role, NGOs (verified or pending), volunteers, complaints and offers.
4. Mocks: `aiService` (axios to FastAPI), the OpenAI paths, `emailService`/nodemailer, and Redis (an in-memory fake plus a "throws on connect" variant for fail-open tests).
5. AI-Service harness: `pytest` + FastAPI `TestClient`. Model singletons and the Redis client are monkeypatched, so **no model downloads in tests**.

**Affected files:** `Backend/server.js`, new `Backend/src/app.js`, `Backend/package.json` (+ lockfile), new `Backend/vitest.config.js`, new `Backend/tests/**`, new `AI-Service/requirements-dev.txt`, new `AI-Service/tests/**`, new `AI-Service/pytest.ini`.

**Dependencies and conflicts:** `mongodb-memory-server` downloads a mongod binary (about 100 MB) on first run and caches it in CI. Its MongoDB version must be compatible with Mongoose 9. The AI-Service service modules import `torch` and `transformers` at import time, so tests still need those packages installed (CPU wheels in CI) even though inference is stubbed. Option: lazily import heavy libraries inside the loader functions. That is a small refactor, done only if import time is a problem.

**Edge cases and regressions:** the app-factory refactor must preserve route order (error middleware last), `trust proxy` in production and the CORS list. Concurrency tests must use real parallel requests (`Promise.all`) against the real Mongo engine, not mocks.

**Security and performance:** tests never read `.env` and never touch Atlas or Upstash. The test run should stay under about 60 seconds locally.

**Acceptance criteria**
- `cd Backend && npm test` and `cd AI-Service && pytest` run green offline (after the first binary download) with no `.env` present.
- Covered scenarios: login and invalid or inactive users; refresh rotation and **replay rejection**; logout; role guards on every router; **cross-NGO isolation** for offers, volunteers, needs, assignments and reports; **concurrent NGO acceptance** (exactly one 200, the rest 409); concurrent volunteer seat claims; exact-duplicate fingerprint claims (Redis up and down); notification idempotency and requeue; offer-expiry, redispatch and escalation sweeps are idempotent; **emergency language is never auto-blocked by the ML score**; **severity is never auto-downgraded**; AI-service timeout and Redis outage take the documented fallback.
- AI-Service: service-key enforcement (missing, wrong, correct), Pydantic bounds, the `*_ENABLED=false` paths, the OpenAI-unavailable fallback (`processing_mode`), and cache fail-open.

**Tasks:** T1.01–T1.22 (§7, Phase 1).

---

### R2 — GitHub Actions CI (highest priority)

**Existing:** no `.github/`. The frontend has `oxlint`; the backend and AI service have no linters.

**Required modifications:** ESLint flat config for the backend (`eslint:recommended` + `n` rules kept minimal, so the existing code passes, or is fixed in small commits); `ruff check` for the AI service; three path-filtered workflows (backend, AI service, frontend); a security workflow (dependency review, `npm audit --audit-level=high`, `pip-audit`, gitleaks); Dependabot config; and documentation of the local commands and the branch-protection steps.

**Affected files:** new `.github/workflows/{backend,ai-service,frontend,security}.yml`, new `.github/dependabot.yml`, `Backend/eslint.config.js`, `Backend/package.json`, `AI-Service/ruff.toml`, `README.md`, `CLAUDE.md` §5.

**Dependencies and conflicts:** "Require successful checks before merging" is a **GitHub repository setting** that cannot be committed. It will be documented for you to enable. AI-service CI installs CPU-only torch (`--index-url https://download.pytorch.org/whl/cpu`) with pip caching. Workflows only run after you approve a push, so the first CI run happens after the final push.

**Edge cases and regressions:** if ESLint flags pre-existing problems, each is fixed in its own `fix`/`refactor` commit, or the rule is scoped down. Lint debt is never suppressed wholesale.

**Security and performance:** workflows use `permissions: contents: read`, pinned action major versions, and no secrets (tests need none).

**Acceptance criteria:** `act`-free local equivalents (`npm run lint`, `npm test`, `ruff check .`, `pytest`, `npm run build`) all pass. Each workflow YAML validates (checked with `actionlint` if available, otherwise by review). The README documents every check and the branch-protection setup.

**Tasks:** T3.01–T3.08.

---

### R3 — Docker and Docker Compose (high priority)

**Existing:** none.

**Required modifications**
- `Backend/Dockerfile`: `node:20-alpine` (the documented minimum LTS), `npm ci --omit=dev`, runs as the non-root `node` user, with the same image reused for the API and both workers via different `command`s.
- `AI-Service/Dockerfile`: `python:3.11-slim`, CPU torch, a non-root user, and the Hugging Face cache on a named volume so models download once.
- A root `docker-compose.yml` with services `mongo`, `redis`, `ai-service`, `api`, `worker`, `escalation-worker`, healthchecks (`mongosh ping`, `redis-cli ping`, `/health`, `/api/health/ready`), `depends_on: condition: service_healthy`, named volumes, and env from `Backend/.env`/`AI-Service/.env` via `env_file` (never baked into images).
- A one-shot `seed` service under a `seed` profile.
- `.dockerignore` files that exclude `.env`, `node_modules`, `.venv` and `__pycache__`.

**Affected files:** new `Backend/Dockerfile`, `Backend/.dockerignore`, `AI-Service/Dockerfile`, `AI-Service/.dockerignore`, `docker-compose.yml`, `README.md`.

**Edge cases:** inside Compose, `MONGO_URL`, `REDIS_URL` and `AI_SERVICE_URL` must point at service names, set through compose `environment` overrides. The AI image is large (a few GB), which is documented. The frontend remains `npm run dev` on the host (no container, to avoid over-engineering).

**Acceptance criteria:** `docker compose up -d` brings every service to healthy; `docker compose --profile seed run --rm seed` seeds demo data; `curl localhost:5000/api/health/ready` returns ready; no secrets appear in `docker history`; startup, shutdown, seeding and troubleshooting are documented.

**Tasks:** T4.01–T4.05.

---

### R5 — Request validation and error handling (high priority; implemented before R4, per D11)

**Existing:** ad-hoc validation in some controllers (for example `normalizeCategoryList`), none in others. `errorMiddleware` leaks messages (F6). Response shapes are inconsistent in `authController`.

**Required modifications:** `zod` schemas per resource (`src/validators/*.js`); a `validate` middleware; `AppError` with stable codes; central error mapping (A4); and removal of the duplicated try/catch-to-response code in controllers. Express 5 already forwards async errors, so `try/catch` blocks can be removed where they only call `next`. The frontend's `handleResponse` preserves `code` and `errors`, and `FieldGroup` shows field-level messages.

**Validation coverage:** ObjectId params (400 `INVALID_ID`); enums (status, decision, category, severity, availability); string bounds that mirror schema `maxlength`; array caps; numeric clamps (SLA 5–1440, capacity 1–500); email format and password minimum length on registration; **rejecting objects where strings are expected** (NoSQL injection); pagination bounds.

**Stable error codes:** `VALIDATION_ERROR`, `INVALID_ID`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `DEPENDENCY_UNAVAILABLE`, `INTERNAL_ERROR`.

**Affected files:** new `Backend/src/validators/*`, new `Backend/src/middlewares/validate.js`, new `Backend/src/utils/AppError.js`, `middlewares/errorMiddleware.js`, `middlewares/authMiddleware.js` (codes), every `routes/*.js` and `controllers/*.js` (thinner controllers), the rate-limiter `message` bodies (add `code`), `Frontend/src/services/api.js`, `Frontend/src/components/ui/Field.jsx`.

**Edge cases and regressions:** messages the frontend currently displays must remain human-readable (they become the `message` field). The PDF upload route validates multipart fields after multer. The public submission must not reject valid Hindi text (Unicode-safe length checks). Mongoose validation stays as the second layer.

**Security:** no stack traces or internal messages in 5xx responses. Validation errors never echo secrets back (passwords are excluded from error `path` values).

**Acceptance criteria:** every route has a schema for its body, params and query; malformed input gets 400 with `code` and field `errors` before reaching any service; unknown errors return a generic 500 while the logs hold the full detail; tests cover a representative invalid case per router plus the 11000 → 409 and CastError → 400 mappings; the frontend shows field-level errors on the registration and settings forms.

**Tasks:** T5.01–T5.11.

---

### R4 — OpenAPI / Swagger documentation (high priority)

**Existing:** only the README's API summary table.

**Required modifications:** a hand-written `Backend/openapi/openapi.yaml` (OpenAPI 3.1) split by tag (auth, health, public, ngo, volunteers, offers, assignments, needs, reports, matching, summaries, dashboard, super-admin). It covers bearer auth, the refresh cookie, the `X-Tracking-Token` header, request and response schemas, the error envelope and codes (from R5), and examples, including the anonymous complaint and tracking flow and per-role workflows. It is served by `swagger-ui-express` at `/api/docs`, which is enabled by default outside production and in production only when `API_DOCS_ENABLED=true`. An **alignment test** walks the Express router stack and fails if any mounted route is missing from the spec, or if the spec lists a route that doesn't exist.

**Affected files:** new `Backend/openapi/*.yaml`, `Backend/src/app.js` (docs mount), `Backend/package.json` (`swagger-ui-express`, `yaml`), new `Backend/tests/openapi.test.js`, `README.md`, `.env.example`.

**Edge cases:** helmet's CSP blocks Swagger UI's inline scripts, so apply a relaxed CSP *only* on `/api/docs`.

**Acceptance criteria:** `/api/docs` renders and can "Try it out" against local endpoints with a bearer token; the alignment test passes; every documented error response lists its codes.

**Tasks:** T6.01–T6.07.

---

### R6 — Structured logs and monitoring (high priority)

**Existing:** `morgan("dev")` and emoji `console.*` logs across services, workers and FastAPI. No request or job IDs. Metrics are limited to dashboard counts.

**Required modifications**
- `pino` + `pino-http` with a `requestId` (generated, or taken from an incoming `X-Request-Id`, and echoed back in the response header).
- Redaction paths: `req.headers.authorization`, `req.headers.cookie`, `req.headers["x-tracking-token"]`, `req.query.token`, `*.password`, `*.refreshToken`, `*.token`, `*.guestTrackingToken`, and the phone and email fields in complaint payloads.
- Forward `X-Request-Id` to the AI service through `aiService`. Workers log with a `jobId`, job name, attempt and duration.
- The AI service logs JSON lines (standard `logging` plus a JSON formatter, no new dependency), including the propagated request ID.
- `GET /api/super-admin/system-health` returns: BullMQ job counts per queue (waiting, active, delayed, failed), the age of the oldest waiting job (queue delay), recent failed jobs, the AI-service p50/p95 latency and timeout count (in-process ring buffer), the number of notifications stuck in `QUEUED` beyond the grace period, the API error rate over the last 15 minutes, and a `stalled[]` list of human-readable alerts.
- A runbook: how to trace one complaint through `AgentRun`, `NotificationLog`, offers, escalations and the logs by `complaintId` and `requestId`.

**Affected files:** new `Backend/src/utils/logger.js`, `src/app.js`, `services/aiService.js`, `workers/*.js`, `queues/*.js`, services that use `console.*` (migrated progressively), new `controllers/systemHealthController.js` + route, `AI-Service/main.py` (logging setup), new `docs/runbook.md`, `Frontend` admin page (consumed in Phase 12).

**Edge cases:** log volume in development uses `pino-pretty` only as an optional dev dependency. In-process metrics reset on restart, which is acceptable and documented. With multiple API instances, `system-health` reports per instance plus shared queue data from Redis.

**Security:** a test asserts that tracking tokens, JWTs and passwords never appear in captured log output.

**Acceptance criteria:** every request log line carries `requestId`, method, route, status and latency; every job log carries `jobId`; the redaction test passes; `system-health` is super-admin only and reports queue delay and failed jobs; the runbook exists. *Alerts* are delivered by an external uptime monitor polling `/api/health/ready` and `system-health` (documented). No alerting stack is built.

**Tasks:** T7.01–T7.08.

---

### R7 — Pagination, filtering and sorting (medium priority)

**Existing:** unbounded `find()` calls in lists (F9).

**Required modifications:** a shared `parsePagination`/`paginate` helper (A6). Lists to cover:

| List | Filters |
| :--- | :--- |
| Volunteers | availability, skill, search by name |
| Needs | status, severity |
| Reports | date range |
| Assignments | status |
| NGO verification queue | status |
| Spam queue | date |
| Escalations | status, reason |
| Audit logs | type (notification / agent run), channel, status, date range, `complaintId` |
| NGO case offers and volunteer offers | status (already filtered); add bounds |

Index review: run `explain("executionStats")` on each query against seeded data and add compound indexes (equality → sort → range).

**Affected files:** new `Backend/src/utils/pagination.js`, `repositories/*` (list methods take `{ filter, page, limit, sort }`), `controllers/*`, `validators/*`, `models/*` (indexes), `Frontend/src/services/api.js` and hooks (`placeholderData: keepPreviousData`).

**Edge cases and regressions:** backward-compatible envelope (A2); default limit 100 so current screens don't truncate; `page` beyond the end returns an empty `data` with the correct `total`; ties in the sort key are broken by `_id`. Creating new indexes on Atlas builds them online (noted in the deployment notes).

**Performance:** `countDocuments` runs in parallel with the page query. For audit logs, `estimatedDocumentCount` is used when unfiltered.

**Acceptance criteria:** every list endpoint enforces `limit ≤ 100`; filters are validated by enum; responses include `meta`; ordering is stable across pages (tested); explain plans show `IXSCAN` (no `COLLSCAN`) for the main filters.

**Tasks:** T8.01–T8.08.

---

### R8 — Deployment reliability (high priority before production use)

**Existing:** liveness-only health; no API graceful shutdown; worker shutdown exists; no env validation; no backup docs or load test.

**Required modifications**
- `src/config/env.js`: a zod schema for env vars, validated at startup. Missing required vars (`MONGO_URL`, `JWT_SECRET`, plus `JWT_REFRESH_SECRET` and `AI_SERVICE_API_KEY` in production) fail fast with a clear message listing only the variable *names*. Defaults are applied for optional values.
- `/api/health/live` and `/api/health/ready` (A8), with `degraded: ["redis","ai-service"]` reported where fallbacks exist.
- Graceful API shutdown on SIGTERM/SIGINT: stop accepting connections, drain with a 10-second timeout, then close Mongo, Redis and the BullMQ producers.
- Verify the worker shutdown behaviour with a test or a scripted manual check.
- AI service `/health/ready`, reporting which models are loaded.
- `Backend/scripts/backup.sh` and `restore.sh` (`mongodump --archive --gzip`), documented and tested against the Compose Mongo.
- An `autocannon` load script covering submission (respecting the rate limiter via a test-only bypass flag that is **never** honoured in production), tracking and offer acceptance, with baseline numbers recorded in the docs.

**Affected files:** new `Backend/src/config/env.js`, `server.js`, `config/db.js` (remove `process.exit`; the caller decides), `routes/health.js`, `AI-Service/main.py`, new `Backend/scripts/{backup,restore}.sh`, new `Backend/scripts/load/*.js`, `README.md` (Render health check path changed to `/api/health/ready`).

**Edge cases:** Render's health check must use `live` or `ready` deliberately. Using `ready` means an Atlas blip marks the instance unhealthy, so the recommendation is to point Render at `live` and use `ready` for monitoring (documented). The rate-limit bypass must be impossible when `NODE_ENV=production` (tested).

**Acceptance criteria:** the API refuses to start with a clear message when required env vars are missing; SIGTERM during an in-flight request completes that request before exit; readiness returns 503 when Mongo is down and 200 with `degraded` when Redis or the AI service is down; backup and restore round-trip is verified on Compose; the load test runs and its results are documented.

**Tasks:** T9.01–T9.08.

---

### R9 — Location-based matching (product feature, Phase 14)

**Existing:** text `locationHint` on complaints; NGO `serviceAreas` as strings; text-based matching in `ngoRedispatchService` and `volunteerMatchingService`.

**Required modifications:**
- Optional `location: { type: "Point", coordinates: [lng, lat] }` and `locationAccuracyM` on Complaint, with a `2dsphere` index.
- NGO `serviceCenter` plus `serviceRadiusKm`.
- Optional volunteer `baseLocation`.
- The report form gets an opt-in "Use my current location" (browser Geolocation, with explicit consent copy).
- Ranking adds a distance component (Haversine; no geocoding service) **only when both sides have coordinates**; otherwise the scoring stays identical to today.
- Coordinates are validated (lat −90..90, lng −180..180) and accuracy is capped.

**Edge cases:** imprecise locations (accuracy > 5 km) are treated as absent; NGOs without coordinates still match by text area; no regression in existing rankings (snapshot test on seeded data).

**Security and privacy:** citizen coordinates are visible only to the accepting NGO and assigned volunteers, never on public tracking, and are rounded in logs.

**Acceptance criteria:** distance influences ranking when available; behaviour is unchanged when it isn't (tested); consent is explicit; there is no new external API.

**Tasks:** T14.20–T14.26.

---

### R10 — Account recovery and verification (product feature, Phase 14)

**Existing:** login and refresh only; `emailService` (nodemailer) exists.

**Required modifications:**
- A `PasswordResetToken` collection (hash only, single use, 30-minute TTL index, `usedAt`).
- `POST /auth/forgot-password` always returns 200 with the same message (no enumeration), rate-limited per IP and per email.
- `POST /auth/reset-password` (atomic `usedAt` claim) updates the password and **clears all `refreshTokenHashes`**, invalidating every session.
- An email verification token flow, with `emailVerifiedAt` on User. Login is not blocked for existing users; a banner prompts them. Optionally, verification is required for new NGO admins.
- Frontend pages: forgot, reset and verify.

**Edge cases:** reusing a token → 400; expired token → 400; a reset while logged in elsewhere → the other sessions' refresh fails; when email is unconfigured, the endpoints return 503 `DEPENDENCY_UNAVAILABLE` and the UI explains.

**Acceptance criteria:** all of the above is covered by tests, and no response or timing reveals whether an email is registered (constant work path).

**Tasks:** T14.10–T14.15.

---

### R11 — Live status updates (product feature, Phase 14)

**Required modifications:** per A11, `GET /api/events/stream` (SSE) is authenticated with the same `protect` and role guards. The server keeps a per-connection subscription scoped to the user's `ngoId`, their volunteer ID, or super admin. Services and workers publish domain events (`offer.created`, `offer.expired`, `complaint.status_changed`, `assignment.updated`, `escalation.opened`) to Redis pub/sub. On the client, a hook invalidates the matching TanStack queries, reconnects with backoff, and refetches all live queries on reconnect so no updates are missed. Heartbeats run every 25 seconds.

**Edge cases:** Redis down → the stream is unavailable and the client falls back to polling (`refetchInterval`), which T11.06 already adds; token expiry mid-stream → the server closes, and the client refreshes and reconnects; proxy buffering is disabled with `X-Accel-Buffering: no`.

**Acceptance criteria:** an NGO never receives another NGO's events (tested); offers appear without a manual refresh; a reconnect refreshes stale data.

**Tasks:** T14.06–T14.09.

---

### R12 — SMS or WhatsApp notifications (product feature, Phase 14)

**Existing:** a `NotificationLog` outbox with idempotency and requeue, and CONSOLE/EMAIL channels.

**Required modifications:** refactor the channels into a provider interface (`send(notification) → { providerMessageId, status }`); an SMS adapter behind `NOTIFICATION_SMS_ENABLED` with a console/mock implementation (vendor per D8); recipient preferences and consent (`notificationPreferences`, `smsConsentAt`) on User and Volunteer; delivery status fields (`providerMessageId`, `deliveryStatus`, `deliveredAt`) plus an optional webhook endpoint once a vendor is chosen; and per-channel daily caps to control cost.

**Acceptance criteria:** retry and deduplication behaviour is unchanged (tests); no SMS is sent without consent; the mock adapter is exercised end to end.

**Tasks:** T14.27–T14.31.

---

### R13 — Operations dashboard improvements (product feature, Phase 14)

**Required modifications:** new aggregate endpoints:
- NGO scope (always filtered by `req.user.ngoId`): offer response time p50/p90 (`respondedAt − createdAt`), unresolved cases by severity, overdue assignments (past their SLA), and failed notifications.
- Super admin: the same, platform-wide, with an optional `ngoId` filter, plus queue delays from `system-health`.

Filters: severity and period (24 h, 7 d, 30 d). Small SVG chart primitives (bar, sparkline) with text alternatives. Aggregations use indexed `$match` on `createdAt` first.

**Acceptance criteria:** an NGO cannot filter by another `ngoId` (403, tested); numbers match seeded fixtures; dashboards render loading, empty and error states.

**Tasks:** T14.01–T14.05.

---

### R14 — Frontend redesign (high priority)

**Existing:** a coherent warm-editorial token system (`styles/index.css`) and 15 UI primitives, but with the defects in F12–F19: no mobile navigation in app shells, accent contrast failure, card-only lists, decorative noise, and weak state handling (full-area spinners).

**Required modifications:** evolve the existing identity rather than replacing it (see §6). Revise the tokens (AA accent, severity scale, motion); self-host the fonts (D4); rebuild the primitives for accessibility; add `PageHeader`, `DataTable`, `Pagination`, `FilterBar`, `SeverityBadge`, `Timeline`, `KeyValue`, `CopyField`, `Sheet` and skeleton variants; responsive app shells (sidebar → rail → drawer, plus a volunteer bottom tab bar); and redesigns of **every** page (6 public, 7 NGO, 3 volunteer, 5 admin). Remove fabricated numbers and filler copy.

**Affected files:** `Frontend/src/styles/index.css`, `Frontend/package.json`, `components/ui/*`, new `components/domain/*`, `layouts/*`, every `pages/**/*.jsx`, `app/routes.jsx`, `index.html` (theme-color and font preload). **API integrations, auth flow and role routing are preserved**, and `services/api.js` changes only for additive features (pagination `meta`, error `code`/`errors`, the tracking header).

**Constraints honoured:** no AI model or processing changes; no framework rewrite; animations are subtle and respect reduced motion; dependencies are limited to fonts and test tooling.

**Acceptance criteria:**
- Every page passes the `frontend-design` visual review checklist at 360, 768, 1280 and 1440 px.
- Mobile navigation works in all three app shells.
- WCAG AA contrast for all text and controls (spot-checked with a contrast tool).
- Keyboard-only walkthrough of report → track → login → accept offer succeeds.
- Every data view has designed loading, empty, error and success states.
- No hard-coded colours outside `index.css` (`grep` check).
- No fabricated metrics.
- Lint and build are clean.

**Tasks:** Phases 10–12 (T10.*, T11.*, T12.*).

---

### R15 — Frontend engineering improvements (high priority)

**Required modifications:**
- Reusable primitives and domain components (above), and removal of duplicated `Row`/stat markup in the Overview and Analytics pages.
- Route-level `React.lazy` code splitting per role area.
- Per-resource query tuning (`staleTime`, polling for live queues, `keepPreviousData` for pagination).
- Self-hosted fonts with `font-display: swap` and preloads.
- Form validation (client-side, mirroring the server's zod rules, with server field errors mapped back).
- An error boundary per layout.
- Vitest + Testing Library unit and component tests.
- Playwright smoke E2E (D9), with frontend lint, test and build in CI.

**Acceptance criteria:** the initial JS chunk for public routes drops measurably (before and after recorded from the `vite build` output); `npm test` passes; the E2E smoke suite passes locally against Compose plus Vite; the CI frontend job runs lint, test and build.

**Tasks:** T11.05–T11.06, T13.01–T13.08.

---

### R-CD — Continuous deployment (later)

**Plan:** documentation only in this effort. Write a `docs/deployment.md` proposal covering a staging environment, smoke checks against `/api/health/ready`, manual production approval with GitHub Environments, and rollback with Render's previous deploy and Vercel's instant rollback. **No CD workflow will be created** until CI has been stable and you approve. Deployment credentials can't (and shouldn't) be configured from here.

**Tasks:** T15.01.

---

## 6. Frontend design specification

### 6.1 Design direction: "Calm Command"

The product serves people in crises and the teams answering them. The interface must feel **calm, credible and fast**, like a well-run operations desk, not a startup landing page or an alarm panel.

| Principle | What it means in practice |
| :--- | :--- |
| **Severity and time first** | Every case row leads with a severity rail (a 3px left border in the severity colour plus a text label) and a relative time or countdown. These are the two things users scan for. |
| **Ledger, not cards** | Operational screens use tables and hairline-divided lists. Cards are reserved for discrete actionable objects (an offer to accept, a task in progress). No nested cards and no card-wrapped sections. |
| **One accent, used once** | Terracotta marks the single most important action or state on a screen. Everything else is ink on ivory. |
| **Editorial voice for people, operational voice for staff** | Public pages use generous Fraunces headings and plain, reassuring copy. Dashboards are denser, with Plex Sans and tabular numerals. |
| **Motion explains change** | Motion is used only for state changes (new offer arrives, offer accepted, countdown urgency, toast). No ambient decoration. |

**Signature details** (distinctive without decoration):
- Monospace case IDs and tracking tokens (`RS-2026-00412`).
- Serif numerals for headline stats.
- Small-caps eyebrows above section titles.
- A vertical status timeline on the tracking page that mirrors the real `Complaint.status` lifecycle.
- A restrained ivory "paper" canvas with hairline rules.

**Removed:**
- The hero radial-gradient glow and pulsing SVG network, replaced by a typographic hero and a real-data strip.
- `StatCard` watermark icons.
- `backdrop-blur` and `shadow-2xl`.
- "Powering decentralized…" filler copy.
- Fabricated fallback metrics.

### 6.2 Typography and font selection

| Role | Font | Rationale |
| :--- | :--- | :--- |
| Display and headings | **Fraunces** (variable, `opsz` axis; weights 400–600) | Already the brand voice. Warm, humane and distinctive. Kept. |
| UI and body | **IBM Plex Sans** (400/500/600) + **IBM Plex Sans Devanagari** (400/500/600) | Inter is the default face of countless generic dashboards and has **no Devanagari**. Complaints arrive in Hindi, so Plex Sans and its Devanagari companion render mixed English/Hindi text in one coherent design. It has open counters, is legible at 13px, and its industrial-humanist character suits an operations tool. |
| Data and IDs | **IBM Plex Mono** (400/500) | Case IDs, tracking tokens, timestamps and countdowns: it disambiguates 0/O and 1/l/I, and it aligns digits. |

**Loading:** self-hosted with `@fontsource-variable/fraunces`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-sans-devanagari` and `@fontsource/ibm-plex-mono`. Only the latin, latin-ext and devanagari subsets and the listed weights are loaded. `font-display: swap`. The two above-the-fold files are preloaded. This removes the render-blocking Google Fonts `@import` (F16).

**Type scale** (rem, base 15px body):

| Token | Size / line-height | Font and weight | Use |
| :--- | :--- | :--- | :--- |
| `display` | 3.25rem / 1.05 (mobile 2.25rem) | Fraunces 500, opsz 96, tracking −0.02em | Landing hero only |
| `h1` | 1.875rem / 1.15 (mobile 1.5rem) | Fraunces 500 | Page title (one per page) |
| `h2` | 1.375rem / 1.25 | Fraunces 500 | Section title |
| `h3` | 1.0625rem / 1.4 | Plex Sans 600 | Card and table-group title |
| `body` | 0.9375rem / 1.6 | Plex Sans 400 | Default text |
| `small` | 0.8125rem / 1.5 | Plex Sans 400/500 | Table cells, metadata |
| `eyebrow` | 0.6875rem / 1.3, uppercase, tracking 0.08em | Plex Sans 600 | Section labels |
| `stat` | 2.25rem / 1 | Fraunces 500, `tabular-nums` | KPI numbers |
| `mono` | 0.8125rem / 1.4 | Plex Mono 500 | IDs, tokens, countdowns |

Limit each screen to Regular, Medium and Semibold weights. Prose is capped at `max-w-prose` (about 68ch). Headings use `text-balance`.

### 6.3 Colour palette and design tokens

The three-colour discipline is retained, and the accent is **re-tuned for AA contrast**. All values live in the `@theme` block of `Frontend/src/styles/index.css`. Contrast ratios are verified with a checker in T10.03, and values are adjusted there if a pair falls short.

| Token | Value | Use | Contrast target |
| :--- | :--- | :--- | :--- |
| `canvas` | `#FAF9F5` | Page background (ivory) | — |
| `surface` | `#FFFFFF` | Tables, cards, inputs on focus | — |
| `surface-subtle` | `#F3F1EA` | Table headers, input fill, hover rows | — |
| `border` | `#E4E0D6` | Hairlines and dividers | — |
| `border-strong` | `#CBC5B8` | Input borders, focused separators | ≥ 3:1 vs surface for input outlines |
| `ink` | `#171612` | Primary text | ≥ 15:1 |
| `ink-secondary` | `#55524A` | Secondary text | ≥ 7:1 |
| `ink-muted` | `#6F6B62` | Metadata only | ≥ 4.5:1 on canvas |
| `accent-500` | `#D97757` | Brand terracotta for **non-text** use only: focus-ring tint, small marks, illustrations | — |
| `accent-600` | `#B5492F` | Accent buttons (white text), links, active nav indicator | ≈ 5.3:1 with white; ≈ 5.0:1 on canvas |
| `accent-700` | `#8F3823` | Hover and pressed accent | — |
| `accent-50` | `#FBEEE8` | Selected row and active nav background tint | — |
| `critical` / `critical-bg` | `#B42318` / `#FDECEA` | CRITICAL severity, destructive actions, errors | ≥ 4.5:1 on its bg |
| `high` / `high-bg` | `#A64B00` / `#FDF1E2` | HIGH severity, warnings, expiring countdowns | ≥ 4.5:1 |
| `medium` / `medium-bg` | `#2F5E9E` / `#EAF1FA` | MEDIUM severity, info | ≥ 4.5:1 |
| `low` | `ink-secondary` on `surface-subtle` | LOW severity | ≥ 4.5:1 |
| `success` / `success-bg` | `#2D6B45` / `#E8F3EC` | Resolved, accepted, available | ≥ 4.5:1 |

**Other tokens:**
- Radius: `sm 6px` (badges inside tables), `md 10px` (inputs, buttons in dense UIs), `lg 14px` (cards, sheets), `pill` (primary buttons, chips). This replaces the single 1.25rem card radius, which made everything look like a bubble.
- Elevation: `e0` hairline only (default); `e1 0 1px 2px rgb(23 22 18 / .05)` for cards; `e2 0 8px 24px rgb(23 22 18 / .08)` for menus and sheets only. No glows.
- Spacing: the Tailwind 4px scale. Page padding is 16/24/32px; section gap 32px; card padding 20/24px; table row height 48px (comfortable) or 40px (dense, admin audit).
- Motion: `--ease-out: cubic-bezier(.16,1,.3,1)`; durations `fast 150ms`, `base 220ms`, `slow 400ms`; everything wrapped in `motion-safe`.
- Focus ring: `2px solid accent-600` with a 2px offset on canvas.
- `color-scheme: light`. Dark mode is out of scope.

**Severity mapping (single source):** implemented once in `components/domain/SeverityBadge` and `utils/severity.js`. Severity is always rendered as **colour + text label + icon** (`AlertOctagon`, `AlertTriangle`, `Info`, `Minus`).

### 6.4 Visual hierarchy

Each screen follows this order:

1. **Page header:** eyebrow (area), H1, a one-line purpose, and the primary action on the right (stacked on mobile).
2. **Needs attention strip** (operational screens only): items with countdowns or critical severity. It is shown only if it is non-empty, so there is no empty noise.
3. **Primary work surface:** a table or queue with filters directly above it.
4. **Secondary context:** stats, help text and history, visually quieter (`ink-secondary`, smaller type).

Rules:
- One H1 per page.
- One accent element per viewport.
- Numbers that need action are larger than numbers that inform.
- Destructive actions are never the visually dominant control.

### 6.5 Layout and component architecture

**Grid and containers**
- App content uses `max-w-7xl`; forms and detail views `max-w-2xl`; the public site `max-w-6xl`.
- Gutters are 16px on mobile, 24px on tablet and 32px on desktop. A 12-column grid is used for dashboards.

**App shell**

| Breakpoint | Navigation |
| :--- | :--- |
| ≥ 1024px (`lg`) | 248px sidebar: eyebrow (role), NGO or user name, nav items with count badges, and the account block at the bottom |
| 768–1023px (`md`) | 72px icon rail with tooltips and labels exposed through `aria-label` |
| < 768px | 56px top bar with a menu button that opens a left `Sheet` drawer containing the full nav. **The volunteer app also has a bottom tab bar** (Home, Offers, Tasks) for thumb reach. |

- The top bar is solid `canvas` with a bottom hairline (no blur), and an account menu with name, role and Log out (a labelled button).

**Component tiers**
```
components/ui/        primitives — Button, IconButton, Badge, Card, Field(Label/Input/Textarea/Select),
                      Modal, Sheet, ConfirmDialog, Tabs, SegmentedControl, Toast, Spinner, Skeleton*,
                      EmptyState, ErrorState, InlineAlert, PageHeader, DataTable, Pagination,
                      FilterBar, KeyValue, Timeline, CopyField, Sidebar/Rail/BottomTabs, Chart(Bar, Sparkline)
components/domain/    SeverityBadge, StatusBadge, CaseRow, OfferCard, CountdownChip (moved),
                      VolunteerRow, AssignmentRow, ComplaintTimeline, StatStrip
pages/<role>/         compose domain + ui; no raw class duplication; data only via hooks/api
```

- `DataTable` API: `columns=[{ key, header, cell, align, priority }]`, `rows`, `loading`, `empty`, `onRowClick`, `getRowHref`.
  - `priority` decides which columns survive on mobile, where rows render as stacked `<li>` items with the two highest-priority fields prominent.
  - It uses real `<table>`, `<th scope="col">` and `aria-sort` semantics.
- `PageHeader`: `eyebrow`, `title`, `description`, `actions`.
- Primitives keep the existing conventions: `className` passthrough, variant maps as constants, and `...props` spread.

### 6.6 Responsive behaviour

| Element | 360px | 768px | 1280px+ |
| :--- | :--- | :--- | :--- |
| Navigation | Drawer (plus bottom tabs for volunteers) | Icon rail | Full sidebar |
| Tables | Stacked rows, top 2–3 priority fields | Table with priority columns | Full table, sticky header |
| Page header actions | Full-width below the title | Inline right | Inline right |
| Stat strip | 2-up grid | 4-up | 4-up with sparklines |
| Modals | Bottom sheet, full width, max 90vh | Centred dialog | Centred dialog |
| Report form | Single column, sticky submit bar | Single column `max-w-2xl` | Same, plus a side help panel |
| Landing | Stacked hero, CTA full width | Two-column hero | Two-column hero with live stats |

- Touch targets are ≥ 44×44px.
- Long IDs and emails use `break-all` or `truncate` with a `title`.
- No horizontal page scroll at 360px (checked by screenshot).

### 6.7 User interactions and interface states

**States (required on every data view)**

| State | Treatment |
| :--- | :--- |
| Loading | Shape-matched skeletons (table rows, stat tiles, detail blocks). `Spinner` only inside buttons. Nothing shifts when data arrives. |
| Empty | `EmptyState` with a specific message and the next step ("No pending offers. New cases appear here automatically; this page refreshes every 30s."). Filtered-empty variant: "No results for these filters" with a **Clear filters** action. |
| Error | `ErrorState` with a human message, a Retry button wired to `refetch`, and the request ID shown small for support. Field errors are inline under the input. Form-level errors use `InlineAlert`. |
| Success | Toast for mutations. Inline confirmation for the public flows: a submission success screen with `CopyField` for the tracking ID and token, a "save this" warning, and a link to track. |
| Offline / failure on the public report | The typed text is preserved in `sessionStorage` and restored with a notice. |
| Partial / degraded | `InlineAlert` "AI triage is temporarily slower; your report is saved" when the API reports a degraded dependency. |

**Micro-interactions**
- Buttons: 150ms colour transition and a 1px press-down. Loading keeps the button width (spinner replaces the label, with `aria-busy`).
- An accepted offer collapses its row (220ms height and opacity), and a toast confirms "Case RS-… accepted".
- Countdown chips: neutral at ≥ 10 min, `high` under 10 min, `critical` under 2 min, and an `aria-live` announcement once at the 2-minute mark.
- The availability toggle updates optimistically and rolls back with a toast on failure.
- `CopyField` shows "Copied" for 1.5 seconds, then reverts.
- New rows in live queues fade up (staggered 50ms, max 8). Respects `prefers-reduced-motion`.
- Route changes move focus to the page `h1` and scroll to the top.
- Modals and sheets: focus trap, Esc to close, focus returns to the trigger. `ConfirmDialog` uses specific verbs ("Reject offer", "Block as spam").

**Page-specific intent**

| Page | Primary task | Key changes |
| :--- | :--- | :--- |
| Landing | Report or track an emergency | Typographic hero with two CTAs (accent "Report an emergency", secondary "Track a report"); a numbered how-it-works list; a real-data strip (verified NGOs, cases resolved, median SLA computed from real values only, hidden when unavailable) |
| Report | Submit a complaint quickly | Single column; textarea with character count; optional location; Hindi/English hint; inline validation; sticky submit on mobile; confirmation screen with `CopyField` |
| Track | Understand case status | Token entry (header-based, A9), then `ComplaintTimeline` (current stage highlighted), assigned NGO, clarification prompt, feedback form when resolved |
| Login / Register NGO | Authenticate | Clean form; demo logins only when `VITE_SHOW_DEMO_LOGINS=true` (D7); field-level server errors; password visibility toggle |
| NGO Overview | See what needs action | Needs-attention strip (expiring offers, critical needs, stalled tasks) plus a stat strip plus recent activity |
| Case Offers | Accept or reject fast | Queue table sorted by severity then expiry; countdown chips; inline Accept (accent) and Reject (confirm) |
| Needs & Matching | Staff a need | Need detail beside a recommended-volunteers table (score breakdown on expand) |
| Volunteers | Manage the roster | Paginated `DataTable` with availability and skill filters; register-volunteer sheet |
| Assignments | Track field work | Status-filtered table; status update via a segmented control with notes |
| Reports | Ingest situation reports | Upload (PDF ≤ 5 MB, validated) and text submit; list with AI summary preview |
| Settings | Configure routing | Grouped form sections; real backend defaults; dirty-state Save bar |
| Volunteer Home / Offers / Tasks | Respond in the field | Availability switch on top; the next task first; one-tap accept/decline; progress log with large targets |
| Admin Analytics | Platform health | Stat strip, system-health panel (queues, failed jobs, AI latency) and stalled alerts |
| NGO Verification | Verify NGOs | Queue table; detail sheet; Verify (primary) and Reject (confirm) |
| Spam Queue | Review flagged reports | Table with rule and ML scores, emergency-protection flag, Allow / Block decisions with reasons |
| Escalations | Resolve stuck cases | Table filtered by reason code; resolve sheet with note |
| Audit Logs | Investigate | Dense, paginated, filterable table (type, status, date, complaint ID) with monospace IDs |

---

## 7. Phase-wise implementation strategy and commit checkpoints

**Gate after every phase:** all checks pass, a summary goes to you, and nothing is pushed. ⏸ marks the points where I will stop for your review before continuing.

### Phase 0 — Repository setup and decisions (3–4 commits)
| ID | Task | Commit | Verify |
| :--- | :--- | :--- | :--- |
| T0.01 | Commit project guidelines | `docs(claude): add project guidelines in CLAUDE.md` | Review the diff |
| T0.02 | Commit skills | `docs(claude): add project skill definitions` | Skills load |
| T0.03 | Commit this plan (after approval) | `docs: add implementation plan` | — |
| T0.04 | *(D1 = A only)* Line-ending normalisation | `chore: normalize line endings with gitattributes` | `git diff --ignore-cr-at-eol HEAD~1` is empty |

### Phase 1 — Test harness and critical-path tests: R1 (22 commits)
| ID | Commit | Verify |
| :--- | :--- | :--- |
| T1.01 | `refactor(backend): extract express app factory into src/app.js` (with `import "dotenv/config"` first; F8) | Server starts; `/api/health` OK; all routes respond as before |
| T1.02 | `build(deps): add vitest, supertest and mongodb-memory-server` | `npm ls` |
| T1.03 | `test(backend): add in-memory mongo setup with production guards` | Empty suite runs |
| T1.04 | `test(backend): add factories for users, ngos, volunteers and complaints` | — |
| T1.05 | `test(backend): add mocks for ai service, email and redis` | — |
| T1.06 | `test(auth): cover login, invalid credentials and inactive users` | `npm test` |
| T1.07 | `test(auth): cover refresh rotation, replay rejection and logout` | ✓ |
| T1.08 | `test(auth): cover role guards across protected routers` | ✓ |
| T1.09 | `test(ngo): verify cross-ngo isolation for offers and profile` | ✓ |
| T1.10 | `test(volunteers): verify cross-ngo isolation for roster, needs and assignments` | ✓ |
| T1.11 | `test(routing): ensure concurrent ngo acceptance claims a case once` | ✓ |
| T1.12 | `test(matching): ensure concurrent volunteer acceptance respects seats` | ✓ |
| T1.13 | `test(complaints): cover fingerprint duplicate claims with redis up and down` | ✓ |
| T1.14 | `test(complaints): emergency language is never auto-blocked by ml score` | ✓ |
| T1.15 | `test(complaints): severity is promoted but never auto-downgraded` | ✓ |
| T1.16 | `test(complaints): ai-service outage falls back without corrupting state` | ✓ |
| T1.17 | `test(notifications): verify outbox idempotency and requeue sweep` | ✓ |
| T1.18 | `test(routing): verify offer-expiry and redispatch sweeps are idempotent` | ✓ |
| T1.19 | `test(escalation): verify a single active escalation per reason` | ✓ |
| T1.20 | `build(ai-service): add pytest dev requirements and config` | `pytest --collect-only` |
| T1.21 | `test(ai-service): cover service-key auth and request bounds` | `pytest` |
| T1.22 | `test(ai-service): cover disabled models, openai fallback and cache fail-open` | `pytest` |

### Phase 2 — Critical security and correctness fixes: F1–F7 (8 commits, each with a regression test)
| ID | Commit |
| :--- | :--- |
| T2.01 | `fix(frontend): keep demo credentials out of production builds` (D7) |
| T2.02 | `fix(auth): whitelist fields accepted during ngo self-registration` (F3) |
| T2.03 | `fix(auth): default self-registered ngos to pending verification` (F2/D2; seeds set VERIFIED explicitly) |
| T2.04 | `fix(auth): return 409 and avoid orphan ngo on duplicate registration` (F4, A5) |
| T2.05 | `feat(complaints): accept tracking token via x-tracking-token header` (A9) |
| T2.06 | `fix(frontend): send tracking token in header instead of query string` |
| T2.07 | `fix(backend): stop leaking internal error messages in 5xx responses` (F6) |
| T2.08 | `fix(auth): require a distinct refresh secret in production` (F7) |

⏸ **Checkpoint 1:** the safety net and critical fixes are complete.

### Phase 3 — CI: R2 (8 commits)
| ID | Commit |
| :--- | :--- |
| T3.01 | `build(backend): add eslint flat config and lint script` |
| T3.02 | `build(ai-service): add ruff configuration` |
| T3.03 | `ci: add backend workflow for lint and tests` |
| T3.04 | `ci: add ai-service workflow with cpu torch and pytest` |
| T3.05 | `ci: add frontend workflow for lint and build` |
| T3.06 | `ci: add dependency review, audits and gitleaks secret scan` |
| T3.07 | `build: add dependabot configuration` |
| T3.08 | `docs: document ci checks and branch protection setup` |

*(Lint fixes found during T3.01–T3.02 become separate `fix`/`refactor` commits.)*

### Phase 4 — Docker: R3 (5 commits)
| ID | Commit |
| :--- | :--- |
| T4.01 | `build(backend): add dockerfile and dockerignore` |
| T4.02 | `build(ai-service): add cpu dockerfile with model cache volume` |
| T4.03 | `build: add compose stack with healthchecks and volumes` |
| T4.04 | `build: add compose seed profile` |
| T4.05 | `docs: document docker startup, seeding and troubleshooting` |

### Phase 5 — Validation and error handling: R5 (11 commits)
| ID | Commit |
| :--- | :--- |
| T5.01 | `build(deps): add zod to backend` |
| T5.02 | `feat(backend): add AppError with stable error codes` |
| T5.03 | `feat(backend): map validation, cast, duplicate and upload errors centrally` |
| T5.04 | `feat(backend): add validate middleware and shared schema helpers` |
| T5.05 | `refactor(auth): validate auth payloads and drop duplicated error handling` |
| T5.06 | `refactor(complaints): validate public complaint routes` |
| T5.07 | `refactor(ngo): validate ngo profile and case-offer routes` |
| T5.08 | `refactor(volunteers): validate volunteer, offer and assignment routes` |
| T5.09 | `refactor(backend): validate needs, reports, matching, summary and dashboard routes` |
| T5.10 | `refactor(backend): validate super admin routes` |
| T5.11 | `feat(frontend): surface error codes and field errors from the api` |

### Phase 6 — OpenAPI: R4 (7 commits)
| ID | Commit |
| :--- | :--- |
| T6.01 | `build(deps): add swagger-ui-express and yaml` |
| T6.02 | `docs(api): add openapi base, auth, health and public complaint paths` |
| T6.03 | `docs(api): document ngo, volunteer, offer and assignment paths` |
| T6.04 | `docs(api): document needs, reports, matching, summaries, dashboard and admin paths` |
| T6.05 | `feat(backend): serve interactive api reference at /api/docs` |
| T6.06 | `test(backend): assert mounted routes and openapi spec stay aligned` |
| T6.07 | `docs: link the api reference from readme` |

### Phase 7 — Observability: R6 (8 commits)
| ID | Commit |
| :--- | :--- |
| T7.01 | `build(deps): add pino and pino-http` |
| T7.02 | `feat(backend): add request ids and structured request logs with redaction` (replaces morgan) |
| T7.03 | `test(backend): assert tokens and passwords never reach logs` |
| T7.04 | `refactor(backend): route service logs through the shared logger` |
| T7.05 | `feat(workers): log jobs with ids, attempts and durations` |
| T7.06 | `feat(ai-service): emit json logs with propagated request ids` |
| T7.07 | `feat(backend): add super admin system-health endpoint with queue and ai metrics` |
| T7.08 | `docs: add runbook for tracing a complaint end to end` |

### Phase 8 — Pagination: R7 (8 commits)
| ID | Commit |
| :--- | :--- |
| T8.01 | `feat(backend): add bounded pagination helper with stable sorting` |
| T8.02 | `feat(volunteers): paginate and filter the volunteer roster` |
| T8.03 | `feat(backend): paginate needs, reports and assignments` |
| T8.04 | `feat(backend): paginate ngo verification, spam and escalation queues` |
| T8.05 | `feat(backend): add paginated, filterable audit logs` |
| T8.06 | `perf(db): add indexes backing list filters and sorts` |
| T8.07 | `test(backend): cover pagination bounds, filters and stable ordering` |
| T8.08 | `feat(frontend): support paginated responses in api client and hooks` |

### Phase 9 — Deployment reliability: R8 (8 commits)
| ID | Commit |
| :--- | :--- |
| T9.01 | `feat(backend): validate environment variables at startup` |
| T9.02 | `feat(backend): add liveness and readiness health endpoints` |
| T9.03 | `feat(backend): shut down the api gracefully on sigterm` |
| T9.04 | `test(workers): verify graceful worker shutdown` |
| T9.05 | `feat(ai-service): add readiness endpoint reporting model state` |
| T9.06 | `feat(backend): add mongodb backup and restore scripts` |
| T9.07 | `test(backend): add load test for submission, tracking and acceptance` |
| T9.08 | `docs: document health checks, backups and load-test baseline` |

⏸ **Checkpoint 2:** backend foundations complete (R1–R8).

### Phase 10 — Frontend foundation: R14/R15 (15 commits)
| ID | Commit |
| :--- | :--- |
| T10.01 | `docs(claude): update typography and palette rules for the design refresh` (D4) |
| T10.02 | `build(frontend): self-host fraunces and ibm plex fonts` |
| T10.03 | `style(ui): retune theme tokens for aa contrast, severity and motion` |
| T10.04 | `feat(ui): add focus-visible and reduced-motion base styles` |
| T10.05 | `fix(ui): associate labels, hints and errors with form fields` |
| T10.06 | `fix(ui): make modal accessible and render as sheet on mobile` |
| T10.07 | `fix(ui): announce toasts and label icon-only buttons` |
| T10.08 | `refactor(ui): flatten card, stat and empty-state styling` |
| T10.09 | `feat(ui): add page header and inline alert primitives` |
| T10.10 | `feat(ui): add responsive data table primitive` |
| T10.11 | `feat(ui): add pagination and filter bar primitives` |
| T10.12 | `feat(ui): add severity and status badges with shared mapping` |
| T10.13 | `feat(ui): add timeline, key-value and copy field primitives` |
| T10.14 | `feat(ui): add skeleton variants for tables, stats and details` |
| T10.15 | `feat(ui): add sheet primitive for drawers` |

### Phase 11 — Shells and navigation (6 commits)
| ID | Commit |
| :--- | :--- |
| T11.01 | `feat(ui): make app shell responsive with sidebar, rail and drawer` (F12) |
| T11.02 | `feat(ui): add bottom tab bar to volunteer app on mobile` |
| T11.03 | `refactor(ui): rebuild top bar with accessible account menu` |
| T11.04 | `feat(ui): add mobile menu and persistent report cta to public header` |
| T11.05 | `perf(frontend): lazy-load role areas with route-level code splitting` |
| T11.06 | `feat(frontend): poll live queues and add per-layout error boundaries` (F17) |

### Phase 12 — Page redesigns (21 commits)
| ID | Commit |
| :--- | :--- |
| T12.01 | `feat(ui): redesign landing page around reporting and live network data` |
| T12.02 | `feat(ui): redesign report flow with validation, draft recovery and token copy` |
| T12.03 | `feat(ui): redesign complaint tracking with status timeline` |
| T12.04 | `feat(ui): redesign ngo directory with filters` |
| T12.05 | `feat(ui): redesign login and ngo registration forms` |
| T12.06 | `feat(ui): redesign ngo overview around needs-attention items` |
| T12.07 | `feat(ui): redesign case offers as a prioritised queue` |
| T12.08 | `feat(ui): redesign needs and matching with recommendation table` |
| T12.09 | `feat(ui): redesign volunteer roster as a paginated table` |
| T12.10 | `feat(ui): redesign task allocations with inline status updates` |
| T12.11 | `feat(ui): redesign situation reports list and upload` |
| T12.12 | `feat(ui): redesign ngo settings with real backend defaults` (F18) |
| T12.13 | `feat(ui): redesign volunteer home around availability and next task` |
| T12.14 | `feat(ui): redesign volunteer offers for one-tap responses` |
| T12.15 | `feat(ui): redesign volunteer tasks with progress logging` |
| T12.16 | `feat(ui): redesign admin analytics with system health panel` |
| T12.17 | `feat(ui): redesign ngo verification queue` |
| T12.18 | `feat(ui): redesign spam review queue with policy explanations` |
| T12.19 | `feat(ui): redesign escalations queue with reason filters` |
| T12.20 | `feat(ui): redesign audit logs as a filterable table` |
| T12.21 | `fix(ui): remove fabricated fallback metrics and filler copy` (F18, F19) |

### Phase 13 — Frontend testing and performance: R15 (8 commits)
| ID | Commit |
| :--- | :--- |
| T13.01 | `build(frontend): add vitest, testing library and jsdom` |
| T13.02 | `test(frontend): cover api client refresh single-flight and logout` |
| T13.03 | `test(frontend): cover role-based route guards` |
| T13.04 | `test(ui): cover accessible field, modal and data table behaviour` |
| T13.05 | `test(frontend): cover report form validation and draft recovery` |
| T13.06 | `build(frontend): add playwright smoke tests using system chrome` (D9) |
| T13.07 | `ci: run frontend unit tests in ci` |
| T13.08 | `perf(frontend): tune query caching per resource` |

⏸ **Checkpoint 3:** core scope complete. About 137 commits so far. Final review, then you decide on Phase 14 and on pushing.

### Phase 14 — Product features: R9–R13 (optional tranche, about 31 commits)
| ID | Commit |
| :--- | :--- |
| T14.01 | `feat(dashboard): add response-time and unresolved-case metrics` |
| T14.02 | `feat(dashboard): add overdue assignment and failed notification metrics` |
| T14.03 | `feat(dashboard): add scoped severity and period filters` |
| T14.04 | `feat(ui): add lightweight svg bar and sparkline charts` |
| T14.05 | `feat(ui): add operations panels to ngo and admin dashboards` |
| T14.06 | `feat(backend): add authenticated event stream with redis fan-out` |
| T14.07 | `feat(backend): publish offer, complaint and assignment events` |
| T14.08 | `feat(frontend): subscribe to live events with reconnect and refetch` |
| T14.09 | `test(backend): verify event stream access scoping` |
| T14.10 | `feat(auth): add hashed single-use password reset tokens` |
| T14.11 | `feat(auth): add non-enumerating forgot and reset password endpoints` |
| T14.12 | `feat(auth): revoke all sessions after password reset` |
| T14.13 | `feat(auth): add email verification flow` |
| T14.14 | `feat(ui): add forgot, reset and verify email pages` |
| T14.15 | `test(auth): cover recovery and verification flows` |
| T14.20 | `feat(complaints): store optional validated coordinates` |
| T14.21 | `feat(ngo): add service centre and radius with geo index` |
| T14.22 | `feat(volunteers): add optional base location` |
| T14.23 | `feat(routing): factor distance into ngo ranking with text fallback` |
| T14.24 | `feat(matching): factor distance into volunteer ranking with fallback` |
| T14.25 | `feat(ui): add opt-in current location to report form and settings` |
| T14.26 | `test(routing): cover distance ranking and missing-location fallbacks` |
| T14.27 | `refactor(notifications): introduce channel provider interface` |
| T14.28 | `feat(notifications): add sms channel with mock provider` |
| T14.29 | `feat(notifications): add recipient preferences and consent` |
| T14.30 | `feat(notifications): track provider delivery status` |
| T14.31 | `test(notifications): verify retries and deduplication across channels` |

### Phase 15 — CD proposal (1 commit)
| ID | Commit |
| :--- | :--- |
| T15.01 | `docs: propose staged continuous deployment with manual approval` |

**Commit budget summary**

| Tranche | Phases | ≈ Commits |
| :--- | :--- | :--- |
| Core | 0–13 | ~137 |
| Product features | 14 | ~31 |
| CD docs | 15 | 1 |
| **Total** | | **~165** (target ≥ 50 ✔) |

---

## 8. Testing and validation strategy

| Level | Tooling | Scope | When |
| :--- | :--- | :--- | :--- |
| Static | `node --check`, ESLint, ruff, oxlint, `py_compile` | Every changed file | Every commit |
| Unit | Vitest (Backend and Frontend), pytest | Policies (spam, classification, severity), pagination, validators, error mapping, primitives | Every commit touching the logic |
| Integration | Vitest + supertest + mongodb-memory-server | Routes end to end against real Mongo semantics: auth, tenancy, concurrency, idempotency | Every backend commit after Phase 1 |
| Contract | OpenAPI alignment test | Routes ↔ spec | From Phase 6 onward |
| E2E smoke | Playwright (system Chrome) | Report → track; login per role → land on home; NGO accepts an offer | Phases 13 and 14 |
| Visual | Headless Chrome screenshots at 360×740, 768×1024, 1280×800 and 1440×900, plus the `frontend-design` checklist | Every redesigned page and state | Phases 10–12 |
| Accessibility | Keyboard walkthrough, contrast checker on the token pairs, optional `@axe-core/playwright` in the smoke suite | Shells, forms, modals, tables | Phases 10–13 |
| Performance | `vite build` chunk sizes before and after; autocannon baseline; `explain()` on list queries | Bundle, API throughput, indexes | Phases 8, 9, 11 and 13 |
| Manual | `curl` 2xx/400/401/403/409 per changed endpoint; Compose stack run | Anything without automated coverage | As needed, reported honestly |

**Rules**
- Tests use isolated data only (in-memory Mongo, a fake Redis, mocked AI, OpenAI and SMTP), and there is a guard against non-local DB URLs.
- A bug fix comes with a regression test, ideally committed first (`test(...)`, then `fix(...)`).
- Each phase report lists what ran, what passed and what wasn't verified, with failure output.

---

## 9. Risks, conflicts and regression watch-list

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| App-factory refactor changes env load order (F8) | JWT secret or AI URL become `undefined` → auth breaks | `import "dotenv/config"` as the first import; a startup smoke test; login test in T1.06 |
| CRLF state (D1) | Unreadable diffs; accidental mass commits | D1 decision; explicit-path staging only |
| NGO default → PENDING (D2) | Newly registered NGOs stop receiving cases until verified | Intended behaviour; seed scripts verify demo NGOs; documented in README |
| Envelope additions (`meta`, `code`, `errors`) | Consumers that strictly check shapes | Additive only (A2); the frontend is updated in the same phase |
| Default list limit 100 | Very large rosters truncated before the UI paginates | The UI paginates in Phase 12; 100 exceeds current data volumes |
| Tracking token header (A9) | Old links or clients using `?token=` | Query still accepted (deprecated) and redacted in logs |
| `mongodb-memory-server` binary download | Slow first run; offline CI failure | Cache in CI; document it |
| AI-service CI install size (torch) | Slow CI | CPU wheels plus pip cache; models are never downloaded in tests |
| Swagger UI vs helmet CSP | Docs page blank | Relax CSP only on `/api/docs` |
| Readiness used as the Render health check | Restarts during an Atlas blip | Point Render at `live`; use `ready` for monitoring |
| Font swap (D4) | Visual regressions; layout shift | Metric-compatible fallbacks; preload; screenshot review |
| Redesign scope creep | Long-lived half-done UI | Page-per-commit; each page complete and shippable on its own |
| SSE with multiple instances (Phase 14) | Missed events | Redis pub/sub fan-out plus refetch on reconnect; polling fallback |
| Branch protection is a GitHub setting | Cannot enforce "required checks" from code | Documented for you to enable |

---

## 10. Explicitly out of scope

- Changes to AI models, prompts, thresholds or processing workflows (the roadmap's frontend constraint, and safety-critical).
- TypeScript migration, framework changes, or a CSS framework other than Tailwind.
- Dark mode.
- Prometheus, Grafana or other external monitoring stacks; paging or alert integrations (documented approach only).
- Actual CD pipelines, cloud configuration, secrets setup, and any `git push`. Pushing happens only after your explicit approval.
- Choosing or contracting an SMS/WhatsApp vendor (D8).
- Repo-wide code reformatting (D10).

---

*Awaiting review. On approval, implementation starts at Phase 0, following the `implementation` and `git-management` skills, and stops at each ⏸ checkpoint.*
