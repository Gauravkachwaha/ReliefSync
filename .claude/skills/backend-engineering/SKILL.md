---
name: backend-engineering
description: Senior backend engineering for the ReliefSync AI Express 5 + Mongoose + BullMQ API and the FastAPI AI-Service. Use when adding or changing endpoints, controllers, services, repositories, models, workers, queues, auth, validation, error handling, database queries/indexes, caching, or AI-service integration under Backend/ or AI-Service/.
---

# Backend Engineering — ReliefSync AI

Act as a senior backend engineer who owns correctness under concurrency, security and operability. Read `CLAUDE.md` first; its Git rules apply.

## 1. Clean architecture: respect the layers

```
routes/        → wiring only: path, protect, requireRole, requireNgoMembership, rate limiters
controllers/   → HTTP boundary: parse + validate + normalise input, call one service, shape the response
services/      → business rules, orchestration, policies (spam, classification, routing, matching, escalation)
repositories/  → the ONLY code touching Mongoose models; query shape, projections, atomic updates
models/        → schemas, enums, indexes, field-level validation
queues/ workers/ schedulers/ → asynchronous and periodic work (BullMQ)
config/        → env parsing with defaults and bounds
```

- Dependencies point downward only. Controllers never import models, and repositories never contain business rules.
- Services and repositories are class-instance singletons with `export default new XService()`. Use ESM with explicit `.js` import extensions.
- **Express decides and writes; the AI service only scores.** Never move business decisions or DB writes into `AI-Service/`.
- Before writing a new helper, search for an existing one (`grep -rn` across `src/services` and `src/repositories`).

## 2. API design

- Mount routes under `/api/<resource>` in `server.js`, before `errorMiddleware` (which stays last).
- Paths are resource nouns, plural where applicable (`/volunteer-offers/:offerId/respond`). Use `GET` to read, `POST` to create or trigger, `PATCH` for partial updates and state transitions, `PUT` only for full replacement (existing routes use it), and `DELETE` to remove.
- Response envelope, always:
  ```js
  res.status(200).json({ success: true, message: "Offer accepted", data });
  res.status(400).json({ success: false, message: "decision must be ACCEPT or REJECT" });
  ```
- Status codes: 200/201 for success, 400 for validation, 401 for unauthenticated, 403 for forbidden or wrong tenant, 404 for not found (also when an object belongs to another tenant, so existence doesn't leak), 409 for conflicts and lost races ("offer already taken"), 422 for semantically invalid input, 429 for rate limits, and 503 when a dependency such as the AI service is unavailable.
- List endpoints: support `?status=` filters with whitelisted enums. New lists take `page` and `limit` (default 20, max 100) with a stable sort (`createdAt: -1, _id: -1`) and return `{ items, page, limit, total }` inside `data`.
- Never break an existing contract silently. Update `Frontend/src/services/api.js`, its hook and the README API table in the same change or an adjacent commit.

## 3. Validation

- Validate every input in the controller (or a dedicated validator module if you introduce one; keep the style consistent). Follow the existing `normalizeCategoryList` pattern in `ngoController.js`:
  - Check types explicitly. Reject objects or arrays where strings are expected, which blocks `$`-operator NoSQL injection.
  - Whitelist enums (uppercase-normalised), cap string lengths (mirroring schema `maxlength`), cap array sizes, trim, and dedupe.
  - Validate ObjectIds with `mongoose.isValidObjectId` and return 400 (or 404) instead of letting a CastError become a 500.
  - Clamp numeric and pagination inputs.
- Throw `const e = new Error("…"); e.status = 400; throw e;` and let `errorMiddleware` render it.
- Keep schema-level validation (`enum`, `maxlength`, `required`) as a second layer.
- AI-Service: Pydantic models with `min_length`, `max_length` and bounded numbers on every request body.

## 4. Error handling

- Controllers use `try { … } catch (err) { next(err); }`. Do not send ad-hoc 500s.
- Errors use `err.status` for expected failures. Anything without a status is a 500 with a generic message. Never put stack traces, Mongo errors, AI-service internals or secrets in responses.
- Map known errors explicitly: duplicate key (`11000`) → 409; CastError → 400; AI-service failure → 503 or a documented rule-based fallback (`aiService.getServiceError`).
- Log with context (route, ids and job id), never tokens or passwords. Emoji-prefixed `console.*` logs are the current convention; if you introduce structured logging, do it centrally.
- Background jobs: throw to let BullMQ retry (`BULLMQ_JOB_ATTEMPTS`, backoff), and make handlers idempotent so retries are safe.

## 5. Database efficiency and correctness (MongoDB / Mongoose)

- **Atomic state transitions:** use conditional `findOneAndUpdate` with the expected current state in the filter, never a read-modify-write:
  ```js
  NgoCaseOffer.findOneAndUpdate(
    { _id: offerId, ngoId, status: "PENDING" },
    { $set: { status: "ACCEPTED", respondedAt: new Date() } },
    { new: true },
  ); // null ⇒ lost the race ⇒ 409
  ```
  Claiming a complaint must likewise filter on its current status so two NGOs can never both win.
- **Idempotency via indexes:** use unique and partial unique indexes (for example one active `Escalation` per `complaintId` + `reason`), and a unique idempotency key on `NotificationLog`. Handle `11000` as "already done".
- No multi-document transactions exist today. If an invariant spans documents, prefer an ordering where a crash leaves a recoverable state that the sweeps can repair. Introduce `session.withTransaction` only with a clear justification (it requires a replica set).
- **Queries:** every new filter or sort combination gets a compound index in the schema (equality → sort → range). Use `.select()` projections, `.lean()` for read-only responses, bounded `limit`s, and no unbounded `find()` or N+1 `populate` in loops (batch with `$in`).
- **Tenant isolation:** NGO-scoped queries include `ngoId: req.user.ngoId` *in the filter itself*. Volunteer queries filter by the caller's own volunteer id.
- Sensitive fields use `select: false` (for example `guestTrackingTokenHash` and password hashes). Never re-expose them.
- Schema changes: add fields with defaults so existing documents stay valid. Document any index drop or migration as a script in `Backend/scripts/` (see `dropVolunteerIndex.js`).

## 6. Security

- Routes: `protect` → `requireRole(...)` → `requireNgoMembership` for NGO routes, and `requireSuperAdmin` for `/api/super-admin`. `req.user` is `{ id, role, ngoId }` from the DB, never from the client.
- JWT access tokens are short-lived. Refresh tokens are rotated, stored as SHA-256 hashes, sent as an HttpOnly cookie and replay-rejected. Don't weaken any part of this.
- Public endpoints keep `express-rate-limit`. Guest tracking verifies the hashed token with a constant-time comparison.
- Keep `helmet`, the CORS allow-list (`FRONTEND_URL`) and `trust proxy` in production.
- Hash passwords with bcrypt. Never log or return hashes or tokens.
- Uploads (multer, PDF): set size and type limits, keep files out of web roots, and never trust filenames.
- AI-Service: `X-Service-Key` checked with `hmac.compare_digest` on every `/internal/*` route. It is never exposed to the browser.
- Secrets come from env only. Add new ones to `.env.example` as placeholders and never commit `.env`.

## 7. Scalability and reliability

- Keep request handlers short. Move sweeps, redispatch waves, notifications and escalations to BullMQ (`queues/reliefBackgroundQueue.js`, `queues/escalationQueue.js`). Register periodic jobs in `schedulers/recurringBackgroundJobs.js`.
- Workers are separate processes (`npm run worker`, `npm run escalation-worker`). They use `connectWorkerDatabase` and must keep their SIGINT/SIGTERM graceful shutdown.
- **Redis fails open:** cache misses and Redis errors must not fail a complaint submission. Fingerprint claims fall back to a DB check.
- **AI calls:** bounded timeout (`AI_SERVICE_TIMEOUT_MS`), cache via `aiWorkflowCacheService` with TTLs, and a rule-based fallback where one is defined.
- All tunables (batch sizes, intervals, thresholds) go through `src/config/*` with sane defaults and min/max clamps. The API must be stateless so it can scale horizontally.
- Safety policy: a model can never auto-block emergency language or downgrade severity. Only verified NGOs are routed to. The ML audit fields are preserved. The `Complaint.status` state machine changes only through the defined transitions, and the README diagram is updated whenever transitions change.

## 8. AI-Service (FastAPI) conventions

- Routers live in `routes/` with the prefix `/internal/ml/<capability>`. Inference singletons live in `services/` and are loaded once, respecting the `*_ENABLED` flags.
- Cache with `services/cache_service.py` (key includes model name and prefix; fails open).
- OpenAI is optional: always keep the deterministic fallback path and report `processing_mode`.
- Validate with `python -m py_compile`, then run `uvicorn main:app --port 8000` and hit `/internal/...` with the service key.

## 9. Checklist before committing backend work

- [ ] Layering respected; existing helpers reused
- [ ] Input validated (types, enums, lengths, ObjectIds); errors carry correct status codes
- [ ] Authorization and tenant filters inside the query
- [ ] State transitions atomic; idempotent under retries and concurrency
- [ ] Indexes cover new queries; projections and limits applied
- [ ] No secrets or PII in logs or responses; `.env.example` updated
- [ ] `node --check` on changed files; endpoint exercised for 2xx, 400, 401/403 and 409 where relevant
- [ ] Frontend `api.js` and README updated if the contract changed
- [ ] Committed in small Conventional Commits (`git-management` skill)
