# CLAUDE.md — ReliefSync AI

Guidance for Claude Code (and any contributor) working in this repository. Read it fully before making changes.

---

## 1. Git rules (mandatory — these override any default behaviour)

1. **Always work on the current branch.** Never create, switch, rename or delete branches, and never use worktrees unless the user explicitly asks.
2. **Preserve existing user modifications.** Never run `git checkout -- <file>`, `git restore`, `git reset --hard`, `git stash`, `git clean` or anything else that discards working-tree changes you did not make.
3. **Stage only what you changed, by explicit path:** `git add path/to/file`. **Never** run `git add -A`, `git add .` or `git commit -a` (see §1.1).
4. **Make small, atomic, meaningful local commits throughout development.** Each commit is one logical change that builds and runs on its own. Commit as you finish each unit of work, not in one large batch at the end.
5. **Aim for at least 50 meaningful new commits** across a development effort, where the scope genuinely justifies that many. The number is a target, not a quota. Rule 7 always takes precedence.
6. **Follow Conventional Commits:** `type(scope): imperative summary` (≤ 72 chars), with an optional body explaining *why*.
   - Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`.
   - Scopes: `backend`, `ai-service`, `frontend`, `workers`, `auth`, `complaints`, `routing`, `matching`, `notifications`, `escalation`, `ui`, `deps`, `docs`.
   - Examples: `fix(routing): skip unverified NGOs in redispatch wave`, `test(auth): cover refresh-token replay rejection`.
7. **Never create artificial commits:** no empty commits, no whitespace-only or line-ending-only churn, and never split one logical change into fragments just to raise the count.
8. **Never push** (`git push` in any form, including tags) until the user explicitly approves the final push.
9. **Never rewrite existing history:** no `rebase`, `commit --amend` of existing commits, `reset` to earlier commits, `filter-branch`/`filter-repo`, or force-push.
10. **Never commit sensitive information:** no `.env` files, API keys, JWT secrets, DB/Redis URLs with credentials, SMTP passwords, real user PII, model weights, `node_modules/`, `.venv/` or `__pycache__/`. Check `git diff --cached` before every commit.

### 1.1 Line endings and file modes (important)

- **Line endings:** `.gitattributes` (`* text=auto eol=lf`) normalises every text file to LF; this was approved as decision D1 in `implementation_plan.md`. Write files with LF. Never commit CRLF-only churn.
- **File modes:** the repository lives on an NTFS mount that reports every file as executable, and the local `core.filemode` is `true`. Plain `git status` therefore lists many files whose only change is a mode flip from 644 to 755. **Always run git with `git -c core.filemode=false …`** (for `status`, `diff` and `add`), so the executable bit never gets committed. Do not change the user's git config.
- The local `Backend/.env` and `AI-Service/.env` exist and are git-ignored. Never read them aloud, print them, copy them or commit them.

---

## 2. Project overview

ReliefSync AI is an AI-assisted disaster and community relief coordination platform. It runs this pipeline:

1. A citizen submits an anonymous public complaint (no login) and receives a private tracking token. Only the token's SHA-256 hash is stored.
2. Spam screening: a rule engine plus a BERT spam model. **Emergency language is never auto-blocked by a model.**
3. Exact duplicates are detected with a Redis `SET NX EX` fingerprint claim, falling back to a DB check. Semantic duplicates are detected with multilingual-e5 embeddings.
4. Field extraction uses an OpenAI LLM (`gpt-4o-mini`), with a deterministic rule-based fallback.
5. Category and severity classification blends rules with a zero-shot mDeBERTa model. Severity may be raised automatically but is **never silently lowered**.
6. Wave-based dispatch offers the case to **verified** NGOs. An expiry and redispatch sweep opens the next wave if nobody accepts.
7. After an NGO accepts, ranked volunteer offers go out, followed by assignments and progress tracking.
8. Notifications go through an idempotent outbox. Cases that automation cannot resolve are escalated to a human (super admin) with a reason code.

`Complaint.status` is a strict state machine: `SUBMITTED → PROCESSING → READY_FOR_ROUTING → NGOS_NOTIFIED → NGO_ACCEPTED → VOLUNTEER_MATCHING → PARTIALLY/FULLY_ASSIGNED → IN_PROGRESS → RESOLVED`. Side states are `BLOCKED`, `REVIEW_REQUIRED`, `DUPLICATE`, `NEEDS_CLARIFICATION`, `REJECTED_AS_SPAM` and `CANCELLED`. README.md has the full diagram. Never infer state from side tables, and never add a transition without updating the README diagram.

**Roles:** `super_admin`; NGO `admin` and `coordinator`; `volunteer`; anonymous public users.

---

## 3. Architecture

```
Frontend (React SPA, Vite)  ──HTTPS/JSON──▶  Backend (Express 5 API, /api/*)
                                               │  ├─▶ MongoDB (Mongoose) — all durable state
                                               │  ├─▶ Redis — AI-call cache, dedupe claims, BullMQ queues
                                               │  └─▶ AI-Service (FastAPI) — internal, X-Service-Key auth
                                               ▼
                               BullMQ workers (separate processes)
                               ├─ reliefBackgroundWorker.js  (offer expiry, redispatch, notifications, requeue, health)
                               └─ escalationWorker.js        (escalation sweeps)
```

**Core boundary:** Express owns every business decision and every database write. The AI service **only returns scores and extractions**. It never writes to MongoDB and never decides routing. Keep it that way.

### Directory map

| Path | Purpose |
| :--- | :--- |
| `Backend/server.js` | Express app: helmet, CORS allow-list from `FRONTEND_URL`, morgan, route mounting, error middleware last |
| `Backend/src/routes/` | Express routers. Attach `protect`, `requireRole(...)`, `requireNgoMembership` and rate limiters here |
| `Backend/src/controllers/` | HTTP layer: parse and validate input, call services, shape `{ success, message?, data }` responses |
| `Backend/src/services/` | Business logic (complaint pipeline, spam/classification policy, routing, matching, escalation, notifications, AI client) |
| `Backend/src/repositories/` | All Mongoose access. Atomic state transitions use conditional `findOneAndUpdate` |
| `Backend/src/models/` | Mongoose schemas (Complaint, NGO, NgoCaseOffer, Volunteer, VolunteerOffer, Assignment, Escalation, NotificationLog, …) |
| `Backend/src/queues/`, `workers/`, `schedulers/` | BullMQ producers, worker processes and recurring-job registration |
| `Backend/src/config/` | DB, BullMQ and tuning configs. These read env vars with defaults |
| `Backend/scripts/` | Seeders (`createDemoData`, `createSuperAdmin`), diagnostics and manual job enqueuers |
| `AI-Service/main.py` | FastAPI app: extraction/priority/summary endpoints, service-key check |
| `AI-Service/routes/` | `/internal/ml/*` routers: spam, embeddings, classifier, cache |
| `AI-Service/services/` | Model loading and inference singletons, OpenAI client, Redis cache (fails open) |
| `Frontend/src/app/` | `App.jsx`, `routes.jsx` (role-segmented route tree), `RequireRole` guard |
| `Frontend/src/layouts/` | `PublicLayout` plus NGO, Volunteer and SuperAdmin app shells |
| `Frontend/src/pages/{public,ngo,volunteer,admin}/` | Route pages |
| `Frontend/src/components/ui/` | Design-system primitives, exported via `index.js` |
| `Frontend/src/hooks/api/` | TanStack Query hooks, one file per backend resource |
| `Frontend/src/services/api.js` | The **only** HTTP client: `apiFetch` with single-flight refresh-token retry |
| `Frontend/src/context/` | `AuthContext` (user, `ROLE_HOME`), `ToastContext` |
| `Frontend/src/styles/index.css` | Tailwind v4 `@theme` design tokens. This is the single source of colour, type and radius |

---

## 4. Technology stack

| Layer | Stack |
| :--- | :--- |
| Frontend | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4 (`@tailwindcss/vite`), lucide-react, Vite 8, oxlint. JavaScript/JSX (no TypeScript) |
| Backend | Node.js (ESM, `"type": "module"`), Express 5, Mongoose 9, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, morgan, multer + pdf2json, nodemailer, axios, ioredis/redis, BullMQ 5 |
| AI service | Python 3.11+, FastAPI, Uvicorn, Pydantic, PyTorch, Transformers, sentence-transformers, redis-py, OpenAI SDK (<2) |
| Data | MongoDB (Atlas in production), Redis (Upstash in production) |
| Deploy | Frontend on Vercel (root `Frontend/`). Backend, two workers and AI service on Render. The AI service needs ≥ starter plan for RAM |

Local toolchain seen on the dev machine: Node 24, Python 3.14. The documented minimums are Node 20+ and Python 3.11+.

---

## 5. Build and run

### Environment
Copy each `.env.example` to `.env` (`Backend/`, `AI-Service/`, and optionally `Frontend/`) and fill in values. `AI_SERVICE_API_KEY` must match between Backend and AI-Service. Every new env var **must** be added to the matching `.env.example` with a safe placeholder and a comment.

### Install
```bash
cd Backend && npm install
cd ../AI-Service && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd ../Frontend && npm install
```

### Seed (needs MongoDB)
```bash
cd Backend && node scripts/createDemoData.js && node scripts/createSuperAdmin.js
```

### Run (each in its own terminal; Redis and MongoDB must be running)
```bash
redis-server
cd AI-Service && uvicorn main:app --reload --port 8000
cd Backend && npm run dev                 # API on :5000 (nodemon)
cd Backend && npm run worker              # BullMQ background worker
cd Backend && npm run escalation-worker   # escalation worker
cd Frontend && npm run dev                # SPA on :5173
```

### Build, lint and checks
```bash
cd Frontend && npm run lint && npm run build     # oxlint + production build
cd Backend && node --check <file>.js             # syntax check (no linter configured)
cd AI-Service && python -m py_compile <file>.py  # syntax check
curl localhost:5000/api/health && curl localhost:5000/api/health/ai-service
```

Do not start long-running servers or download ML models unless the task needs it. Model downloads are large.

---

## 6. Development and coding standards

### General
- Read the surrounding code first and extend what exists. Reuse existing services, repositories, UI primitives and hooks before adding new ones.
- Keep changes minimal and scoped to the task. Do not reformat untouched code. There is no Prettier config, so match each file's existing style (2-space indent, double quotes and semicolons in Backend JS).
- Do not add dependencies without a clear need. Mention every new one to the user and update the lockfile through the package manager.
- Do not change public API shapes, env var names or model field names without updating every consumer (Backend, Frontend `api.js`, AI-Service, README).

### Backend (Express)
- Follow the layering **route → controller → service → repository → model**. Controllers never touch Mongoose models directly. Services hold business rules.
- Use ESM imports with explicit `.js` extensions. Repositories and services are exported as class-instance singletons.
- Use the response envelope `{ success: boolean, message?: string, data?: any }` everywhere.
- Errors: throw `Error` objects with a numeric `status` (for example `error.status = 400`) or pass them to `next(err)`. `errorMiddleware` renders them. Never leak stack traces or internal details in 5xx messages.
- Validate and normalise every input in the controller (types, enums, array length caps, string length caps, ObjectId validity). See `normalizeCategoryList` in `ngoController.js`.
- **Concurrency:** claim and transition state with conditional atomic updates (`findOneAndUpdate({ _id, status: "PENDING" }, …)`), never read-then-write. Rely on unique and partial unique indexes for idempotency (for example one active `Escalation` per complaint and reason). Notifications must stay idempotent.
- **Tenant isolation:** every NGO-scoped query filters by `req.user.ngoId`. Every volunteer-scoped query filters by the caller's own volunteer record.
- **Fail-open dependencies:** Redis cache and fingerprint claims must degrade gracefully when Redis is down. AI-service failures surface as 503 or a rule-based fallback, never as a silently wrong decision.
- Read config from env through `src/config/*` helpers with safe defaults and bounds. Do not scatter raw `process.env` reads in new code.
- Long or periodic work belongs in BullMQ jobs, not in the request path. Jobs must be idempotent and retry-safe. Workers must keep their SIGINT/SIGTERM graceful shutdown.

### AI service (FastAPI)
- Every `/internal/*` endpoint requires the `X-Service-Key` header, checked with `hmac.compare_digest`.
- Use Pydantic models with `min_length` and `max_length` bounds for all request bodies.
- Load models once as module-level singletons and respect the `*_ENABLED` flags. Return a clear "disabled/unavailable" response instead of crashing.
- The Redis cache fails open. Cache keys include the model name and version prefix.
- Return scores, labels and extractions only. No business decisions and no DB writes.

### Safety-critical AI policy (do not weaken)
- A model alone can never block or downgrade an emergency-sounding report.
- Severity may be auto-promoted, never auto-demoted.
- Keep the audit fields (`mlPredictedCategory`, `mlCategoryConfidence`, `finalCategorySource`, `classificationPolicyStatus`, `AgentRun` logs) even when rules win.
- Only `verified` NGOs are eligible for automatic routing.

---

## 7. Frontend quality standards

- **Data access:** components call TanStack Query hooks from `src/hooks/api/`, and hooks call `api.*` in `src/services/api.js`. Never call `fetch` directly from components. Add new endpoints to `api.js` and wrap them in a hook. Use stable, hierarchical `queryKey`s and invalidate every affected key in mutation `onSuccess`.
- **Routing and auth:** add routes in `app/routes.jsx` under the correct `RequireRole` group and layout. Client guards are UX only. The backend must enforce authorization.
- **Design system:** build from `components/ui` primitives (`Button`, `Card`, `Badge`, `Modal`, `ConfirmDialog`, `Field`, `Tabs`, `EmptyState`/`ErrorState`, `Spinner`/`Skeleton`, Toasts). Use theme tokens (`bg-canvas`, `text-text`, `text-primary`, `rounded-card`, `font-display`, …) from `styles/index.css`. **No hard-coded hex colours or new fonts.**
  - Three-colour discipline: ivory canvas, warm ink and one terracotta accent (`accent-600` for text and buttons, which meets WCAG AA). Semantic colours only for status and destructive actions.
  - Fraunces for headings, IBM Plex Sans (with IBM Plex Sans Devanagari for Hindi) for UI text, IBM Plex Mono for IDs, tokens and countdowns. Fonts are self-hosted through `@fontsource`; never load third-party font CSS.
- **States:** every data view handles loading (skeleton/spinner), empty (`EmptyState`), error (`ErrorState` or toast) and success. Disable buttons while mutations are pending, and use `ConfirmDialog` for destructive actions.
- **Accessibility:** use semantic HTML, label every input (`Label`/`FieldGroup`), keep visible focus states, make everything keyboard-operable (modals trap focus and close on Esc), give icon-only buttons an `aria-label`, and maintain WCAG AA contrast.
- **Responsive:** layouts must work from 360px mobile to desktop. Volunteers and the public use phones.
- **Hooks:** follow the rules of hooks (oxlint enforces `react/rules-of-hooks`). Components are function components. Only components are exported from component files.
- **Performance:** avoid unnecessary re-renders and request waterfalls, keep the bundle lean (lucide icons are tree-shaken, so import them individually), and lazy-load heavy pages if the bundle grows.
- `npm run lint` and `npm run build` must pass with no new warnings.

---

## 8. Security guidelines

- **Auth:** short-lived JWT access tokens in `Authorization: Bearer`. Refresh tokens are rotated, stored hashed and sent as an HttpOnly cookie (`sameSite=none; secure` in production). Replay of a used refresh token must stay rejected. Never log tokens.
- **Authorization:** protect every non-public route with `protect` + `requireRole(...)` (+ `requireNgoMembership` for NGO routes). `/api/super-admin/*` requires `super_admin`. Check object ownership in the query itself, not after fetching.
- **Public endpoints** (`/api/public/*`) stay rate-limited. Guest tracking compares hashed tokens only. Never store or return raw tracking tokens after creation.
- **Never** weaken `helmet`, the CORS allow-list or rate limits. Never commit secrets. Never trust client-supplied roles, `ngoId` or status values.
- **Input:** bound every string and array, whitelist enums, and guard against NoSQL operator injection (reject objects where strings are expected). Uploads (multer/PDF) need size and type limits.
- **AI service** is internal only. Keep the service-key check and never expose it to the browser.
- **Logs:** no passwords, tokens, secrets or unnecessary PII in logs or error responses.

## 9. Performance guidelines

- Index every new query pattern in the Mongoose schema. Use `.select()` and `.lean()` for read-only lists and avoid unbounded `find()`. Add pagination with a max page size to new list endpoints.
- Cache expensive AI calls through the existing Redis cache services with sensible TTLs.
- Keep request handlers fast: offload sweeps, notifications and redispatch to BullMQ.
- Batch sizes and intervals come from env-configured values in `src/config/`.
- The AI service runs heavy models, so avoid per-request model loads and keep inputs length-bounded.

---

## 10. Testing and validation requirements

There is **currently no automated test suite or CI** (see `BACKEND_IMPROVEMENT_ROADMAP.md`). Until one exists:

1. Run the syntax checks for every changed file: `node --check` (Backend), `python -m py_compile` (AI-Service), and `npm run lint && npm run build` (Frontend).
2. Verify changed endpoints manually against a running stack (`curl` or the UI), covering success, validation-error (400), unauthenticated (401) and forbidden (403) cases.
3. For concurrency or dispatch changes, reason through double-accept, retry and redispatch idempotency explicitly, and describe that reasoning in the commit body.
4. Report honestly what was and wasn't verified. Never claim tests passed if none were run.

When a test suite is introduced (as the roadmap recommends), use isolated test databases, mock OpenAI, SMTP and the AI service, and never touch production data. Priorities: auth and refresh rotation, NGO isolation, concurrent offer acceptance, duplicate submission, redispatch idempotency, emergency-language protection, and Redis/AI-down behaviour. New logic should come with tests once the harness exists, committed as separate `test(...)` commits.

---

## 11. Definition of done (per change)

- [ ] Scoped, minimal change that follows the layering and conventions above
- [ ] Inputs validated, authorization and tenant isolation enforced, no secrets or PII leaked
- [ ] `.env.example` and README updated if config, API surface, state machine or setup changed
- [ ] Lint, build and syntax checks pass; manual verification done and reported
- [ ] Staged by explicit path, `git diff --cached` reviewed, committed with a Conventional Commit message
- [ ] Not pushed
