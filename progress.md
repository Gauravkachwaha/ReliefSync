# Implementation Progress — ReliefSync AI

Tracks execution of the approved [`implementation_plan.md`](implementation_plan.md). Requirements come from [`BACKEND_IMPROVEMENT_ROADMAP.md`](BACKEND_IMPROVEMENT_ROADMAP.md); there is no `changes.md` in the repository.

- **Branch:** `main` (no branches created, nothing pushed)
- **Baseline commit:** `70e1505`
- **Approved decisions:** D1–D11 as recommended. Scope D3 = core Phases 0–13 first, then a review checkpoint before the Phase 14 product features. After Checkpoint 2 you asked to continue through all phases, so Phase 14 and 15 were done without a separate Phase 13 review stop.
- **New commits since baseline:** see the [commit progress](#commit-progress) section

Status legend: ✅ done · 🔄 in progress · ⏳ pending · ⚠️ done with caveat · ⛔ blocked

---

## Environment notes

| Item | State | Impact |
| :--- | :--- | :--- |
| MongoDB, Redis | Not installed locally | Backend tests use `mongodb-memory-server` and in-memory fakes. Manual runs use an in-memory Mongo. |
| Docker | Not installed locally | Dockerfiles and Compose are written and reviewed but cannot be built or run here (Phase 4 ⚠️). |
| Git file mode | NTFS mount, `core.filemode=true` | All git commands run with `-c core.filemode=false` (see `CLAUDE.md` §1.1). |
| Line endings | Normalised to LF by `.gitattributes` (D1) | The working tree is clean apart from intentional changes. |

---

## Phase status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| 0 | Repository setup, docs, line endings | ✅ |
| 1 | Test harness and critical-path tests (R1) | ✅ |
| 2 | Critical security and correctness fixes (F1–F7) | ✅ (checkpoint) |
| 3 | CI (R2) | ✅ (workflows unexecuted) |
| 4 | Docker (R3) | ⚠️ written, never built |
| 5 | Validation and error handling (R5) | ✅ |
| 6 | OpenAPI (R4) | ✅ |
| 7 | Observability (R6) | ✅ |
| 8 | Pagination (R7) | ✅ |
| 9 | Deployment reliability (R8) | ✅ (checkpoint 2, real backups/CI unverified) |
| 10 | Frontend foundation (R14/R15) | ✅ |
| 11 | Shells and navigation | ✅ |
| 12 | Page redesigns | ✅ |
| 13 | Frontend testing and performance (R15) | ✅ (Playwright local only) |
| 14 | Product features (R9–R13) | ✅ (SMS vendor and real email unverified) |
| 15 | CD proposal | ✅ (proposal only) |

---

## Task log

| Task | Description | Status | Validation |
| :--- | :--- | :--- | :--- |
| T0.04 | Normalise line endings with `.gitattributes` | ✅ | `git ls-files --eol` shows no CRLF in the working tree; the 86 affected files are byte-identical to HEAD |
| T0.01 | Commit `CLAUDE.md` | ✅ | Reviewed; updated for LF and file-mode handling |
| T0.02 | Commit project skills | ✅ | All 7 `SKILL.md` files have valid frontmatter |
| T0.03 | Commit plan and progress tracker | ✅ | — |
| T1.* | Backend vitest harness (in-memory Mongo, fakes) and 250 tests; AI-Service pytest suite (70 tests) | ✅ | See Phase 1 validation |
| T1.fix | Bugs found by tests: partial index never built, refresh rotation always 401, cross-NGO assignment update, 500 on not-found, concurrent duplicate submissions | ✅ | Regression test for each |
| T2.01 | Demo logins only when `VITE_SHOW_DEMO_LOGINS=true`; super-admin demo removed | ✅ | Fresh build contains no demo password |
| T2.02 | Whitelist and bound NGO registration fields | ✅ | `auth.register.test.js` |
| T2.03 | New NGOs default to PENDING | ✅ | Test asserts PENDING |
| T2.04 | 409 on duplicate registration, no orphan NGO, race-safe | ✅ | Concurrent-registration test: one 201, one 409 |
| T2.05/06 | Tracking token via `X-Tracking-Token` (query still accepted, deprecated); frontend updated | ✅ | `complaints.tracking.test.js`, frontend lint/build |
| T2.07 | 5xx responses no longer echo error messages | ✅ | `errorHandling.test.js` |
| T2.08 | Distinct refresh secret required in production | ✅ | `jwtConfig.test.js` |
| T3.* | ESLint (backend), ruff (AI-Service), 4 GitHub workflows, dependabot, README CI docs | ✅ | `npm run lint` 0 errors; `ruff check` clean; workflow YAML parses; **not run on GitHub** |
| T3.fix | `npm audit` found high/critical advisories: fixed by in-range updates plus nodemailer 8→10.6 | ✅ | `npm audit --omit=dev`: 0 vulnerabilities (Backend and Frontend) |
| T4.* | Backend and AI-Service Dockerfiles, compose stack, seed profile, README docs | ⚠️ | YAML parses only. **Docker is not installed, so nothing was built or run** |
| T5.* | zod validation on every router, AppError with codes, central error mapping, frontend ApiError and field errors | ✅ | 310 backend tests passing |
| T5.fix | Regressions and bugs found on the way: registration dropped the routing profile (fixed), volunteer progress note was ignored (fixed), spam decision and escalation resolve were non-atomic (now conditional updates, 409 on repeat) | ✅ | Regression tests for each |
| T6.* | OpenAPI 3.1 spec (50 operations) in `Backend/openapi/`, Swagger UI at `/api/docs`, alignment test, README link | ✅ | UI rendered in headless Chrome under the CSP; alignment test mutation-checked |
| T7.01–T7.04 | pino + pino-http (morgan removed), request ids, redaction, 93 `console.*` calls migrated | ✅ | 323 backend tests; redaction test mutation-checked |
| T7.05–T7.08 | Job logging in workers, AI-Service JSON logs with propagated request id, `GET /api/super-admin/system-health`, runbook | ✅ | Unit/integration tests; AI-Service pytest |
| T8.* | Pagination (page, limit ≤ 100, stable sort, `pagination` metadata beside unchanged `data`) for volunteers, needs, reports, assignments and the super-admin ngos/spam-queue/escalations/audit-logs lists; compound indexes; frontend `toQuery` and `use*Page` hooks | ✅ | `lists.pagination`, `listIndexes` (explain winning plan) tests |
| T9.01 | Startup environment validation (aggregated message, exit 1) via bootstrap modules imported first | ✅ | Smoke-run of `server.js` and a worker with missing vars; 8 unit tests |
| T9.02 | `/api/health/live` and `/api/health/ready` (MongoDB gates readiness; Redis/AI do not), in OpenAPI | ✅ | 200 and 503 tests; alignment test |
| T9.03/04 | Graceful SIGTERM for the API and both workers (drain, close queues/DB, forced-exit timeout `SHUTDOWN_TIMEOUT_MS`) | ✅ | 8 unit tests; real `server.js` against in-memory Mongo exited 0 on SIGTERM. **Workers were only syntax-checked** (they need Redis) |
| T9.05 | AI-Service `GET /ready` with per-model state (503 only on a failed load) | ✅ | 4 pytest cases; ruff clean |
| T9.06 | `backupMongo.sh` / `restoreMongo.sh` (`--confirm` guard, retention, URI never printed) | ⚠️ | Exercised against **stub** mongodump/mongorestore only; no real dump/restore |
| T9.07 | `scripts/loadTest.js` (no new dependency); public limits configurable via `PUBLIC_SUBMIT_RATE_LIMIT_MAX` / `PUBLIC_TRACKING_RATE_LIMIT_MAX` | ✅ | One local run, 200 req/scenario, 100% success. NGO acceptance not load-tested (integration tests cover its concurrency) |
| T9.fix | Replaced deprecated Mongoose `new: true` with `returnDocument: "after"` (32 sites); `FRONTEND_URL` no longer required at startup (would have broken the documented first deploy) | ✅ | Load run shows no Mongoose warnings; 371 tests |
| T9.08 | Runbook: probes, shutdown, backups, load-test baseline; README health-check pointer | ✅ | — |
| T10.* | Self-hosted Fraunces + IBM Plex (Sans, Devanagari, Mono); AA tokens checked by `scripts/checkContrast.mjs` (25 pairs); focus/reduced-motion base; accessible Field, Modal (bottom sheet on phones), Toast, Tabs, SegmentedControl; new PageHeader, InlineAlert, DataTable, Pagination, FilterBar, Severity/Status badges, Timeline, KeyValue, CopyField, skeletons, Sheet | ✅ | Lint, build; component tests in Phase 13 |
| T11.* | Responsive AppShell (sidebar, rail, drawer, volunteer bottom tabs), account menu, public header menu + report CTA, lazy routes, polling and error boundaries | ✅ | Initial JS 378.27 → 318.05 kB after splitting |
| T12.* | All 24 routes redesigned; fabricated metrics, filler copy, legacy aliases and template assets removed | ✅ | Every route screenshotted in headless Chrome at 360/768/1280 against a local backend: no horizontal overflow, no console errors |
| T12.fix | Found while testing: unlabelled token field (FieldGroup render-prop added), first-load focus skipping the skip link, NGO settings seeding invented defaults, tracking had no way to answer clarification questions, system-health endpoint had no UI | ✅ | Regression tests or Playwright checks for each |
| T13.* | vitest + Testing Library (68 tests), Playwright smoke (5 specs × desktop/phone, system Chrome), CI runs unit tests, per-resource query caching; lint at 0 warnings | ✅ | Playwright 10/10 locally; **not run in CI** (needs a stack) |
| T14.01–05 | Operations metrics endpoints (NGO and super admin), SVG BarChart/Sparkline, dashboard panels | ✅ | 12 backend tests with exact fixtures; NGO cannot read another NGO's numbers (403) |
| T14.06–09 | Authenticated SSE stream with Redis relay, model-level event publishing plus explicit announcements for bulk writes, frontend live updates with reconnect/refetch | ✅ | 21 backend + 10 frontend tests; NGO isolation mutation-checked; live update seen in a real browser (offers refetched on an event) |
| T14.10–15 | Hashed single-use reset tokens, non-enumerating forgot/reset, session revocation on reset, email verification, recovery pages and banner | ✅ | 21 backend + 10 frontend tests; session revocation mutation-checked. Real SMTP not exercised |
| T14.20–26 | Optional citizen coordinates, NGO service centre/radius, volunteer base location, distance in NGO and volunteer ranking, opt-in location UI | ✅ | 20 backend + 3 frontend tests incl. unchanged scores without coordinates |
| T14.27–31 | Channel provider interface, SMS channel with mock provider, consent, daily cap, delivery status webhook, volunteer opt-in UI | ✅ | 15 backend tests; no real SMS vendor (D8 open) |
| T15.01 | `docs/continuous-deployment.md` proposal | ✅ | Proposal only |

---

## Validation results

Each phase records what ran, what passed and what could not be verified.

### Phase 0
- Line-ending normalisation verified: `git hash-object` equals the HEAD blob for all 86 files previously shown as CRLF-modified.

### Phase 1
- Backend: `npm test` → 250 passing (includes Phase 2 tests). AI-Service: `pytest` → 70 passing in a venv with ML libraries stubbed.
- Not verified: real MongoDB/Redis servers (tests use `mongodb-memory-server` and fakes), real OpenAI/AI-Service calls.

### Phase 2
- Frontend `npm run lint`: 0 errors, only pre-existing warnings (unused imports, fast-refresh exports). `npm run build` passes.
- Frontend `node_modules` was reinstalled for Linux (previously installed on Windows); `package-lock.json` is unchanged.
- **Deployment notes:** production now refuses to start without a distinct `JWT_REFRESH_SECRET`; self-registered NGOs stay PENDING until a super admin verifies them; `AUTH_RATE_LIMIT_MAX` (default 10) is new.
- Not verified: manual curl against a running stack (no MongoDB locally); covered by supertest integration tests instead.

### Phase 3
- Backend `npm run lint`: 0 errors, 0 warnings. AI-Service `ruff check .`: clean. Workflows were parsed as YAML only.
- The gitleaks action is free for personal repositories but needs a licence for organisation repositories.
- Correction: the commit message of `fix(deps): apply frontend security updates` says the lockfile gained oxlint/rolldown Linux bindings; only a lightningcss Linux binding was confirmed added.

### Phase 4
- Not built: Docker is unavailable. The Dockerfiles, compose file and README section are reviewed by reading only. Please run `docker compose up --build` once and report any failure.

### Phase 5
- Backend: 310 tests pass, lint clean. Frontend: lint (no new warnings) and build pass.
- Not done: the NGO Settings page does not yet show per-field server errors (the registration form does); the dashboard routes take no input so they have no schema.
- New request bounds (reports: title 200, text 20000) are stricter than before.

### Phase 6
- The alignment test compares the spec with the mounted routes (exported `apiMounts`), so a new endpoint without a spec entry fails CI.

### Phase 7
- Not migrated on purpose: the dev-only `console` notification channel and the console email fallback (they print message bodies by design); `Backend/scripts/*` keep `console` for CLI output.
- System-health counters are in memory per API instance and reset on restart.

### Phase 8
- Audit-log pagination was merged into the T8.04 commit rather than a separate one.
- Existing frontend hooks request `limit: 100`; the pages do not yet render pagination controls (Phase 12).
- Follow-up: the dashboard still uses unbounded repository methods.

### Phase 9
- Backend 371 tests and AI-Service 77 tests pass; backend lint and ruff are clean.
- **Deployment notes:** configure Render health checks (`/api/health/ready`, AI `/ready`); the API now exits 1 with a clear list if `MONGO_URL`, JWT secrets or (in production) `AI_SERVICE_URL`/`AI_SERVICE_API_KEY` are missing; new optional env vars `SHUTDOWN_TIMEOUT_MS`, `PUBLIC_SUBMIT_RATE_LIMIT_MAX`, `PUBLIC_TRACKING_RATE_LIMIT_MAX` (leave the last two unset in production).
- Not verified: real `mongodump`/`mongorestore`, worker shutdown with a real Redis, load against Atlas/Upstash or a live AI service.
- Correction: the commit `feat(backend): validate environment variables at startup` listed FRONTEND_URL as required in production; that was reverted in `fix(backend): do not require FRONTEND_URL at startup`.

### Phases 10–13
- Bundle: initial JS 378.27 kB (109.16 gzip) before → 333.57 kB (102.99 gzip) now, with every role area in lazy chunks and more features added.
- Fonts: preload links were not added because Vite hashes the font file names; fonts use `font-display: swap`.
- Token deviations forced by the contrast checker: ink-muted `#6A665D`, high `#9A4500`, border-strong `#8C8678`.
- Not verified: a manual screen-reader pass and real mobile devices (only emulated viewports).

### Phases 14–15
- Backend 461 tests, AI-Service 77, frontend 68 unit + 10 Playwright; backend and frontend lint clean, ruff clean.
- The event relay over Redis is opt-in per process (API and workers enable it); seed scripts and tests never connect to Redis.
- Email verification is optional (a banner, never blocks login). Making it mandatory for new NGO admins needs a product decision.
- Not verified: real SMTP delivery, a real SMS vendor (only the mock), Redis pub/sub across real processes, distance ranking on real addresses.
- Correction: the commit `feat(auth): add email verification flow` contains only the OpenAPI entries; the verification code itself landed in the previous commit (`feat(auth): add non-enumerating forgot and reset password endpoints`).

### Open observations (not part of the plan, need your attention)
- **Request path can hang when Redis is down and BullMQ is enabled.** While testing locally, a complaint submission blocked (no response) because enqueueing a notification waited on an unreachable Redis. CLAUDE.md says dependencies should fail open. Not fixed (outside the plan); it needs a bounded enqueue timeout or `enableOfflineQueue: false` on the producer connection, plus a test.
- With the AI service unreachable, reports without a location hint ended without NGO offers ("being dispatched") while reports with one were routed. Worth confirming this is the intended fallback.
- Six tracked files under `assets/` (banner and screenshots) are deleted in the working tree. I did not touch them and have not staged them; please check whether that is intentional.

---

## Commit progress

| Phase | Commits |
| :--- | :--- |
| 0–9 | 114 (see the earlier table in git history) |
| 10–13 | 52 |
| 14–15 | 30 |

Running total: **196** commits since baseline `70e1505` up to the tracker update (this correction makes 197) (target ≥ 50). The total comes from `git rev-list --count 70e1505..HEAD`; the per-phase split is approximate.
