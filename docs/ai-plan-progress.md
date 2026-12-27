# AI implementation plan: progress

Tracks execution of [`docs/ai-implementation-plan.md`](ai-implementation-plan.md). The older tracker for the previous plan stays in [`progress.md`](../progress.md).

- **Branch:** `main`. No branches created, nothing pushed.
- **Rules:** [`.claude/CLAUDE.md`](../.claude/CLAUDE.md) §0, §1 and §12. Staging is by explicit path with `git -c core.filemode=false`. Commits use the user's git identity with no Claude attribution.
- **Plan owner decisions:** add four agents (escalation triage, citizen clarification, NGO ops assistant, situation report); keep Phase 4.1–4.2 only; no model training.

Status legend: ✅ done · 🔄 in progress · ⏳ pending · ⚠️ done with caveat · ⛔ blocked

---

## Phase status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| 0 | Security and state-machine fixes (Backend) | ✅ (0.1–0.9 done; phase-end suite 57 files, 477 of 477) |
| 1 | AI safety fixes | ✅ (1.1–1.6 done; phase-end Backend suite 59 files, 486 of 486; AI-Service 105 of 105) |
| 2 | Evaluation harness and CI gate | ✅ (2.1–2.5 done; AI-Service suite 123 of 123; llm and zeroshot not run, need --live) |
| 3 | LLMOps | ✅ (3.1–3.5 done; Backend 63 files, 509 of 509; Frontend 9 files, 75 of 75, build ok; AI-Service 141 passed; live OpenAI not run) |
| 4 | Human review feedback | ✅ (4.1–4.2 done; Backend 65 files, 526 of 526; Frontend 10 files, 80 of 80, build ok) |
| 5 | Drift monitoring | ✅ (5.1–5.3 done; Backend 70 files, 555 of 555; Frontend 10 files, 82 of 82, build ok; job not run against a live worker) |
| 6 | Agent platform | ✅ (6.1–6.8 done; Backend 77 files, 600 of 600; Frontend 11 files, 84 of 84, build ok; AI-Service 165 passed, ruff clean; no live OpenAI calls) |
| 7 | Escalation triage agent | ✅ (7.1–7.7 done; Backend 82 files, 646 of 646; Frontend 12 files, 87 of 87, build ok; AI-Service 175 passed, ruff clean; no live OpenAI calls) |
| 8 | Citizen clarification agent | ✅ (8.1–8.4 done; Backend 85 files, 664 of 664; Frontend 13 files, 90 of 90, build ok; AI-Service 176 passed, ruff clean; no live OpenAI calls) |
| 9 | NGO ops assistant | ✅ (9.1–9.4 done; Backend 88 files, 688 of 688; Frontend 14 files, 95 of 95, build ok; AI-Service 177 passed, ruff clean; no live OpenAI calls) |
| 10 | Situation report agent | ⏳ |
| 11 | Agent evals and red-team | ⏳ |
| 12 | Presentation | ⏳ |

---

## Step log

| Step | Change | Status | Commit | Validation |
| :--- | :--- | :--- | :--- | :--- |
| 0.1 | Screen clarification answers (spam and duplicate) before reprocessing | ⚠️ | `17b0307` | Full Backend suite, see step details |
| 0.2 | Cap clarification rounds and claim them atomically | ✅ | `180b8a9` | Full Backend suite: 465 of 465 |
| 0.3 | Require a verified NGO and an active, verified volunteer when accepting | ✅ | `3030c35` | Full Backend suite: 468 of 468 |
| 0.4 | Cancel open offers when an NGO or volunteer loses standing | ✅ | `ad50f4e` | Full Backend suite: 470 of 470 |
| 0.5 | Compare a dummy hash for unknown and inactive accounts | ✅ | `d6218ff` | Full Backend suite: 472 of 472 |
| 0.6 | Revoke all sessions on refresh token reuse | ✅ | `08a3691` | Full Backend suite: 473 of 473 |
| 0.7 | Accept citizen feedback only once | ✅ | `2fdfe58` | Full Backend suite: 475 of 475 |
| 0.8 | Stop returning tracking tokens in URLs | ✅ | `25244fb` | Full Backend suite: 476 of 476 |
| 0.9 | Verify the `%PDF-` signature on report upload | ✅ | `34decc8` | Phase-end full suite: 57 files, 477 of 477 |
| 1.1 | Hindi and Hinglish emergency terms; whole-word keyword matching | ✅ | `99b8b5e` | AI-Service suite: 84 of 84 at the time |
| 1.2 | Duplicate check matches Devanagari locations | ✅ | `e5cdfae` | Targeted: location, duplicate and integration files, 11 of 11 |
| 1.3 | Rule-based extraction fallbacks are not cached | ⚠️ | `cc774ee` | Targeted: 49 of 49; promptVersion part deferred to 1.6 wiring |
| 1.4 | Explicit OpenAI timeout and retries | ✅ | `562dd0c` | AI-Service suite: 89 of 89 |
| 1.5 | Redact phone numbers, emails and IDs before LLM calls | ✅ | `efc45cb` | AI-Service suite: 100 of 100 |
| 1.6 | Delimit complaint text in LLM prompts; PROMPT_VERSION | ⚠️ | `171de54` | AI-Service suite: 105 of 105; version not yet in API response |
| 2.1 | 150-row multilingual labelled dataset and 40-row red-team set | ✅ | `0d90024`, `2f8fad3` | Counts and label checks; README with labelling rules |
| 2.2 | Eval metrics (accuracy, per-class F1, CRITICAL recall, downgrades) | ✅ | `f923b94` | 11 of 11 |
| 2.3 | Eval runner with --live gate | ✅ | `527dbdb` | 4 of 4; live gate verified (llm refused without --live) |
| 2.4 | CI gate on rules baseline | ✅ | `34beb72` | Gate passes; deliberately weakened rules make it fail (critical recall 0.444, 36 downgrades) |
| 2.5 | Publish baseline results (before and after Phase 1) | ✅ | `49d3541` | Rules measured; LLM and zero-shot not run |
| 3.1 | Strict JSON-schema structured outputs; `complete_json` returns usage | ✅ | `863ec7e` | Targeted: structured outputs, PII, prompt, client tests (schema is strict-compatible; enums match sanitizer whitelists) |
| 3.2 | `meta` on LLM responses: promptVersion, model, tokens, latency, cost, fallbackReason | ✅ | `39bc482` | Targeted: meta, fallback and route tests; no text in meta; cost null until prices set |
| 3.3 | `AiCallLog` model (TTL 90 days), repository, fire-and-forget write from `aiService` | ⚠️ | `91df59f` | Targeted: 4 of 4 (unit recording, model indexes, TTL). Commit message wrongly says cache hits write no row; see open items |
| 3.4 | `GET /api/super-admin/ai-metrics` (totals, cost per day, p50/p95, fallback rate, per version) | ✅ | `e4fe964`, `20008a3` | 21 of 21 (200, 400, 401, 403, range rules, percentile index) |
| 3.5 | AI Quality dashboard under super admin | ✅ | `809ce48` | 7 of 7 page tests; full Frontend lint, suite and build |
| 3 fix | `AiCallLog` model reused when its module reloads (surfaced by phase-end run) | ✅ | `c645fb0` | requestIdPropagation test passes again |
| 4.1 | `LabelEvent` written for each spam decision, with rule and shadow-model predictions | ⚠️ | `31cf04b` | Targeted and phase-end; committed together with 4.2 (same service file) |
| 4.2 | `PATCH /api/super-admin/complaints/:id/classification`; reason on severity drop; labels; conditional update (409) | ✅ | `31cf04b` (backend), `4b917f7` (frontend) | Backend integration 13 tests, unit 4 tests; frontend 5 tests |
| 5.1 | `ModelHealthSnapshot` per UTC day: distributions, confidence, disagreement, fallback, correction rate, PSI | ✅ | `5173440` | 13 tests (pure metrics, snapshot, idempotency) |
| 5.2 | Daily BullMQ check; super-admin alert on breach; env-driven thresholds and minimum samples | ⚠️ | `944a5f3` | 25 tests across 5.1 and 5.2. Worker branch and scheduler are not run against Redis here |
| 5.3 | Drift table on AI Quality (`GET /api/super-admin/model-health` added with it) | ✅ | `1a508ba` (backend), `7ff2307` (frontend) | 3 endpoint tests; 9 page tests including breach marking and too-few-samples |
| 6.1 | Agent run logs hold no complaint text (length and hash only) | ✅ | `347c325` | 2 of 2 privacy reproduction tests (failed before the fix); pipeline test passes |
| 6.2 | `POST /internal/agent/step`: stateless step, server-built prompt, PII redaction, `<untrusted>` wrapping, strict final schema | ✅ | `d824dee` | 43 endpoint and auth tests with a patched OpenAI client |
| 6.2b | Step contract accepts tool-call turns (`tool_call_id`, assistant `tool_calls`); malformed turns get 422 | ✅ | `13dbcee` | Endpoint tests (49 with auth); without this the OpenAI tool loop could not be replayed |
| 6.3 | `getAgentConfig()`: off by default, triage needs its own flag, capped budgets | ✅ | `6c2165b` | 4 of 4 config unit tests |
| 6.4 | `AgentRun` trace fields (kind, steps, usage, stopReason, guardrail events, 90-day TTL) | ✅ | `108752a` | 4 trace tests; legacy AgentRun and pagination tests still pass |
| 6.5 | Read-only tool registry; tenancy from ctx; redacted, bounded results; JS PII port | ✅ | `420bd29` | 14 unit tests (registry, serializer, PII parity) |
| 6.6 | Guarded runner (bounded loop, stop reasons) and triage safety checks; `aiService.agentStep`; scripted fake client | ✅ | `c878419` | 13 runner unit tests, lint clean |
| 6.7 | `AgentProposal` with conditional approval, one pending per escalation, re-check of VERIFIED targets | ✅ | `d80e3cb` | 8 integration tests, including a concurrent double-approve (one 200, one 409) |
| 6.8 | LLM traces on the audit logs page | ✅ | `7c22406` | 2 page tests (LLM and rule rows) |
| 7.1 | About 15 relief guides (flood, fire, medical, shelter, child safety and others), each naming the public organisation it draws on | ⚠️ | `3c21ab5` | Docs only. Titles and details are from general knowledge; see Phase 7 scope notes |
| 7.2 | Guideline retrieval: chunks embedded with the e5 passage prefix, in-memory index, top-k above a similarity floor, `POST /internal/rag/retrieve` | ✅ | `574a4d4`, fix `60f0450` | 10 tests (auth, top-k, floor, disabled, bad top_k). `574a4d4` landed with one failing assertion; `60f0450` fixed it |
| 7.3 | Six read-only triage tools; the case comes from the server context; masked excerpts; duplicate check never matches itself. Also fixes ObjectIds being redacted inside tool results (`61e832e`) | ✅ | `61e832e` (fix), `e09398c` (tools) | 9 tool tests, 3 serializer tests; the ObjectId bug was found by a failing test |
| 7.4 | Seven-action triage contract (AI service, `triage-v2`); Express guards with grounding, raise-only severity and the HIGH/CRITICAL spam refusal; job on escalation create, idempotent by escalation id; one pending proposal per escalation | ✅ | `13faf32` (AI service), `5145ff8` (backend) | 22 agent-step tests; 41 across runner, triage integration, proposal and tool tests |
| 7.5 | Approved actions go through existing paths: wave dispatch, a one-NGO offer from the same ranking, duplicate, clarification, review, and raise-only severity with a label | ✅ | `0aac511` | 11 integration tests, including refusals at approval time |
| 7.6 | Super-admin routes: list, manual re-run (202, 409 while pending, 503 when disabled or no queue), approve or reject (404 on another escalation); OpenAPI | ✅ | `56b8a01` (routes), `91d00a2` (tests) | 12 integration tests: 200, 400, 401, 403, 404, 409, 503; OpenAPI alignment passes |
| 7.7 | Proposal card on the escalation sheet: action, rationale, copyable citations, collapsible trace, Approve and Reject behind ConfirmDialog, loading, error and empty states | ✅ | `751e38b`, test fix `3aceaf0` | 3 frontend tests; the classification test mock was updated for the new endpoint |
| 8.1 | Two public-role tools: missing-field check and service-area locality lookup. Neither returns complaint text, tracking data or NGO records | ✅ | `2e78ced` | Unit tests in `clarificationTools.test.js` |
| 8.2 | Clarification agent (`clarification-v1`): at most three questions and a language, stored only while the same round is open; status never changes; fallback to extraction questions or a template; one job per round, queued only when the flag is on | ⚠️ | `1c1d8f1` (AI service), `b92530b` (backend) | 8 integration tests (stored, guardrail refusal, fallback, flag, stale status, round change, queue fail-open). Not run against Redis or a live worker |
| 8.3 | Tracking returns the questions and language only while `NEEDS_CLARIFICATION`; OpenAPI note | ✅ | `de091fe` | 3 tracking tests, plus the existing tracking suite |
| 8.4 | Questions listed with a `lang` attribute that matches the citizen's language; labelled list; hidden once the case moves on | ✅ | `c2b2d63` | 3 frontend tests |
| 9.1 | `AssistantConversation` (server-side history, 20-message cap by atomic `$slice`, 7-day TTL, owner-only reads) | ✅ | `ba839dd` | 3 integration tests (cap, ownership, TTL index) |
| 9.2 | Five read-only tools scoped by `ctx.ngoId`: cases, one case, verified volunteers without names, open offers, impact. Strict arguments refuse `ngoId` | ✅ | `e623c8c`, lint fix `c9abd57` | 8 integration tests: cross-tenant ID returns not found, `ngoId` argument refused, no citizen text or token hash in results |
| 9.3 | `POST /api/ngo/assistant/messages` and `GET …/conversations/:id`; answers verified against the same run's tool results; 503 `DEPENDENCY_UNAVAILABLE` when off, failed or unverified (nothing stored); per-user rate limit; OpenAPI. AI-service schema in `b900687` | ⚠️ | `b900687` (AI service), `ee3e837` (backend) | 13 endpoint tests: 200, 400, 401, 403 (volunteer), cross-tenant 404, injection (citing another NGO's case → 503), disabled, model failure, follow-up history. Rate limit not tested. Tests were written after the code, not before |
| 9.4 | Assistant drawer on the NGO layout: scope note, answers with cited IDs in monospace, follow-up in the same conversation, failed questions returned to the box, unavailable and rate-limited messages | ✅ | `2e1e045` | 5 frontend tests. Case IDs are not links yet, because there is no NGO case page to link to |
| 10.1 | Five read-only sitrep tools (status counts, stuck cases with a 12-hour cutoff, hotspots with a minimum count of 3, escalation summary, AI health). The window comes from the server context | ✅ | `05665f4` | 7 integration tests |
| 10.2 | Situation report schema (`sitrep-v1`) and agent. Narrative may cite only metric keys the tools returned; no digits or spelled-out English numbers in text; unique `windowStart` | ⚠️ | `8aca650` (AI service), `5ee7d31` (backend) | 10 integration tests. Hindi number words are not guarded |
| 10.3 | Daily BullMQ scheduler (`SITREP_CRON`, UTC), idempotent per window; retry on failure through the worker | ⚠️ | `adc5e8e` | 2 unit tests. Not run against live Redis or a worker |
| 10.4 | Super-admin routes: list (paginated), get, generate now (200 EXISTS, 202 QUEUED, 503 when off or no queue); OpenAPI | ✅ | `04d4d1d` | 9 integration tests: 200, 400, 401, 403, 503 |
| 10.5 | Situation report page at `/admin/sitreps`: headline, sections, metric values from `metrics` (missing shown as "No data"), generate button, nav item | ✅ | `4772a97` | 6 frontend tests |
| 11.1 | Scripted trajectory tests for each agent: tool order, tenancy refusal, budget stops, clarification status unchanged, report refusal of unknown keys, triage get then NO_ACTION | ✅ | `b7d7fa4` | 9 integration tests, scripted client only |
| 11.2 | Synthetic scenarios under `Backend/evals/agents/data/`: triage 30, clarification 20, assistant 20, red-team 25 | ⚠️ | `17adb0a` | Shape and content checked by `agentEvalData.test.js` (8). Labels are written by hand and have not been reviewed by a second person |
| 11.3 | Pure metrics (`metrics.js`) and a runner that validates data (`--validate`) and refuses a live run unless `--live` and both AI env vars are set | ⚠️ | `0169df3` | 7 metric tests. The live path is not wired and exits 3, so no agent eval has been run |
| 11.4 | Record real live results with date, scenario version and model | ⛔ | — | Blocked: needs a live run against the AI service with a key. Costs money, so not run without a request |
| 12.1–12.3 | AI pipeline and agent diagram, case study with real numbers, README update (diagram, counts, config, routes, evaluation section) | ⚠️ | `38df215` | Case study cites only committed reports. The Mermaid diagram was not rendered here. The three plan steps share one commit because they change one file |

### Step 0.1 details

- **Reproduction first.** `Backend/tests/integration/publicComplaint.clarify.test.js` was written before the fix. It failed with `screenComplaintText` called 0 times, which confirmed that a clarification skipped spam screening.
- **Fix.** `submitClarification` in `Backend/src/services/complaintService.js` now screens the merged text and runs the semantic duplicate check. The complaint is re-processed only when the spam decision is ALLOW and no duplicate is found. Otherwise the status comes from `getStatusFromSpamDecision` (BLOCK → `BLOCKED`, HOLD → `REVIEW_REQUIRED`), or `REVIEW_REQUIRED` for a possible duplicate.
- **Spam fields.** The clarification update stores the spam and duplicate status fields. The embedding and ML audit fields are not stored on this path, which is a known gap to close in a later step.
- **Deviation from the plan.** The plan lists a separate `test(...)` commit for the failing test. CLAUDE.md §1 requires every commit to build and run on its own, so the test and fix are in one commit.
- **Validation (2026-12-28):** `npx vitest run` on the two clarification files: 8 of 8 pass. `npm run lint`: exit 0. `npm test`: 52 files, 462 of 462 pass.

### Step 0.2 details

- **Reproduction first.** `Backend/tests/integration/concurrency.clarification.test.js` failed before the change. A concurrent answer ran the pipeline a second time (the request hung), and the 4th round was not sent to review.
- **Fix.** `complaintRepository.claimForClarification` is one conditional `findOneAndUpdate` on `status: NEEDS_CLARIFICATION` and `clarificationCount < max`. It sets `PROCESSING`, stores the merged text and spam fields, and increments the count. `moveExhaustedClarificationToReview` handles a case at the cap. `finishProcessing` moves a `PROCESSING` case to BLOCKED or REVIEW_REQUIRED. A request that finds the case already `PROCESSING` gets 409 at the early status check.
- **Config.** `Backend/src/config/clarificationConfig.js` reads `CLARIFICATION_MAX_ROUNDS` (default 3, max 10). It is documented in `Backend/.env.example`.
- **Deviation from the plan.** The plan lists two commits (`feat` and `fix`). The cap and the atomic claim are one conditional write, so they are one commit.
- **Validation:** new file 3 of 3 pass; `publicComplaint.clarify` and `complaints.pipeline` pass. Full suite: 53 files, 465 of 465 pass. Lint exit 0.

### Step 0.3 details

- **Reproduction first.** `Backend/tests/integration/offers.verification.test.js`. Before the fix, an NGO with status `REJECTED` got 200, and a suspended volunteer got 409 (accepted, then blocked by an unrelated conflict).
- **Fix.** NGO accept loads the NGO after the offer is marked `ACCEPTED` and refuses unless `VERIFIED`. The offer is cancelled and the response is 403. Volunteer accept refuses unless `verificationStatus` is `VERIFIED` and `isActive` is true, before any write. The response is 403.
- **Inactive volunteers.** The profile lookup already filters on `isActive`, so an inactive volunteer gets 404 today. That case is a guard test, not a regression reproduction.
- **Validation:** new file and the existing offer suites: 15 of 15 pass. Full suite: 54 files, 468 of 468 pass. Lint exit 0.

### Step 0.4 details

- **Reproduction first.** `Backend/tests/integration/offers.suspension.test.js`. Both tests failed: the NGO's pending offer stayed `PENDING`, and the volunteer's pending offer stayed `PENDING`.
- **Fix.** `services/ngoVerificationService.js` (new) holds the logic that was in the super admin controller. Any status other than `VERIFIED` cancels the NGO's pending offers and redispatches each affected complaint. Volunteer suspension or deactivation cancels that volunteer's pending offers and calls `reDispatchForExpiredOffers`.
- **Deviation from the plan.** The plan says "enqueues a redispatch". No queue job exists for redispatch, so the code calls `ngoRedispatchService.dispatchNextNgoWave` in-process, the same way the expiry sweep does. A failed redispatch is logged after the status change is saved. Adding a dedicated BullMQ job is a possible follow-up.
- **Validation:** new file 2 of 2 pass. Full suite: 55 files, 470 of 470 pass. Lint exit 0.

### Step 0.5 details

- **Reproduction first.** `Backend/tests/unit/authService.timing.test.js`. `bcrypt.compare` was called 0 times for unknown and inactive accounts.
- **Fix.** Unknown and inactive accounts run `bcrypt.compare` against a placeholder hash at cost 10, the same cost used when registering. The hash is computed on first use so startup is not slowed.
- **Validation:** full suite: 56 files, 472 of 472 pass. Lint exit 0.

### Step 0.6 details

- **Reproduction first.** A new test in `Backend/tests/integration/auth.refresh.test.js` logs in twice, rotates one session, replays the old cookie, and checks that the other session is refused. Before the fix, the other session still got 200.
- **Fix.** When rotation fails for a valid JWT, `userRepository.clearRefreshTokenHashes` clears every session of that user. A `security.refresh_reuse` warning is logged with the user ID only; the token is never logged.
- **Trade-off.** Two simultaneous refreshes with the same cookie now end all sessions. This is the intended response to a possible theft, and the commit body records it.
- **Validation:** full suite: 56 files, 473 of 473 pass. Lint exit 0.

### Step 0.7 details

- **Reproduction first.** `Backend/tests/integration/feedback.once.test.js`. A second submission got 200 and overwrote the rating. Two simultaneous submissions both got 200.
- **Fix.** The logic moved from the controller into `complaintService.submitFeedback`. The write is `recordFeedbackOnce`, a conditional update on `status: RESOLVED` and `feedback.rating: null`. A second attempt gets 409. The error codes are unchanged (404, 401, 400). The NGO impact recalculation also moved into the service.
- **Validation:** full suite: 57 files, 475 of 475 pass. Lint exit 0.

### Step 0.8 details

- **Reproduction first.** `Backend/tests/integration/complaints.tracking.test.js`. A `?token=` query string returned 200, and submit returned `trackingUrl`.
- **Fix.** Submit no longer returns `trackingUrl`. Tracking reads only the `X-Tracking-Token` header; a query-string token returns 400. `PUBLIC_TRACKING_BASE_URL` was used only to build `trackingUrl`, so it is removed from `.env.example` and the test env.
- **Checked before removing.** The frontend (`Frontend/src/services/api.js`) sends the header. `Backend/scripts/loadTest.js` sends the header. The e2e smoke spec has no tracking URLs. OpenAPI (`base.yaml`, `paths-public.yaml`) is updated.
- **Validation:** full suite: 57 files, 476 of 476 pass. Lint exit 0.

### Step 0.9 details

- **Reproduction first.** `Backend/tests/integration/reports.validation.test.js` has a new case: a file named `fake.pdf` with plain-text content. Before the fix it returned 201.
- **Fix.** `reportController.createPdfReport` checks that the first five bytes are `%PDF-` before parsing. Otherwise it returns 415. The upload is deleted in a `finally`, so it is removed after parsing as the plan requires, and also after a failure.
- **Note.** The stored `pdfPath` is not read anywhere and no static route serves `uploads/`, so deleting the file does not break a reference.
- **Validation:** `reports.validation.test.js` 9 of 9 pass. Phase-end full suite: 57 files, 477 of 477 pass. Lint exit 0.

### Phase 0 test policy

- Each step runs its targeted test files and lint. The full Backend suite runs once, at the end of the phase, to avoid repeated multi-minute runs.

---

## Environment notes

- **Phase 1 lint and tests need a larger Node heap on this machine.** `npm run lint` (`eslint .`) and `npm test` ran out of memory at the default heap. Both pass with `NODE_OPTIONS=--max-old-space-size=4096`. Phase-end results above used that setting.
- **AI-Service tests** run from `AI-Service` with `python -m pytest`; the venv needed pytest, httpx and ruff installed. ML libraries are stubbed in `conftest.py`.

- The Backend needed `npm ci` before the first test run. The npm output warned that some postinstall scripts were not allowed to run (including `mongodb-memory-server`). The integration tests still ran against the in-memory MongoDB.
- A full `npm test` in `Backend` takes a few minutes, so it is run in the background and its result read when it finishes.
- **Frontend Vitest and build on this Windows machine:** the installed `node_modules` had only the Linux native binding for `rolldown` (1.3.4), so Vitest failed to start. The fix was `npm install --no-save @rolldown/binding-win32-x64-msvc@1.3.4`. `package.json` and `package-lock.json` were not changed.

## Open items

- **Phase 8 scope notes:**
  - The clarification agent runs as BullMQ job `clarification.generate` with id `clarification:<complaintId>:<round>`, after the status is saved. It is queued only when `AGENT_CLARIFICATION_ENABLED` (and `AGENTS_ENABLED`) is on, so the default path does not touch Redis. If the queue is down, the complaint is unchanged and a warning is logged. The known enqueue-hang bug in `progress.md` could still apply when the flag is on.
  - The agent's briefing carries the citizen's text (up to 1000 characters). The AI service redacts PII and wraps it as untrusted before the model sees it.
  - The status never changes. A refused or failed run stores the extraction's questions, or a static template, with a null language.
  - Clearing questions when a new round is claimed (`submitClarification`) has no dedicated test. The round guard in `saveClarificationQuestions` is tested.
  - The worker branch and the queued job were not run against live Redis or a worker here. Tests call the service directly, as the triage tests do.
  - Commit `2e78ced` (step 8.1) moved the comment "Only verified NGOs with the required help category…" above the new `findVerifiedServiceAreas` method, so the comment now sits on the wrong method. Left as is, because fixing it means a new commit on top, which is a small follow-up.
  - No live OpenAI call has been made. Questions are unvalidated for language quality; check them with real Hindi and Hinglish input before showing them as tested.

- **Step 1.3 deferred part:** the cache key does not include a `promptVersion` yet. The version is not returned in the AI response (the response model is fixed), so it arrives with the API work.
- **Step 2.5 (publish baseline eval numbers)** depends on the Phase 2 harness.
- **Default OpenAI timeout (step 1.4):** 20 seconds is above the backend's 10-second AI timeout. The owner should decide whether to lower the default.

- **Commit `17b0307` includes an unrelated staged change.** The index already held a rename `CLAUDE.md → .claude/CLAUDE.md` (0 lines changed) before this session. The step 0.1 commit picked it up because the index was not cleared first. Fixing it means rewriting local history (amend or reset), which needs owner approval, so it is left as is. The commit is local only and not pushed.
- `docs/ai-implementation-plan.md` is still untracked. It is the owner's document, so it has not been committed.
- `.claude/CLAUDE.md` has the §12 and §3 edits from the plan redesign, and they are not committed.
- The clarification path does not store the ML audit fields yet (from step 0.1).
- **Commit `91df59f` has a wrong statement in its body.** It says cache hits write no `AiCallLog` row. That holds for extraction, whose cache sits in the Backend. Classifier results are cached inside the AI service, so a classifier cache hit does reach the Backend, and it is logged with zero tokens and zero latency. Correcting the message means rewriting history, which needs owner approval. The code behaves as described here.
- **Scope of `meta` (step 3.2):** it is returned only by the LLM-backed routes, extraction and classifier predict. Spam, embedding, priority and need-summary responses have no LLM usage and carry no `meta`. The Backend records `calculatePriority` and `generateNeedSummary` nowhere, since they have no usage metadata to record.
- **Cost is null until prices are set.** `OPENAI_INPUT_PRICE_PER_1M_USD` and `OPENAI_OUTPUT_PRICE_PER_1M_USD` are blank in `.env.example`. No price table is baked in, so cost is never guessed. Set these before the dashboard can show dollars.
- **No live numbers yet.** No OpenAI calls were made in Phase 3, and nothing was published as measured performance. The strict-schema and fallback behaviour are covered by mocked tests only.
- **Percentile cost (step 3.4):** p50 and p95 each run a range query that sorts latency and skips to the rank. No index covers latency, only `{ createdAt, operation }`. That is acceptable for the 90-day cap. A `{ createdAt, latencyMs }` index would be needed if volume grows.
- **Step 1.3 deferred part is still open:** the `promptVersion` is now in `meta`, but the Backend cache key does not read it yet.
- **Phase 4 scope notes:**
  - Steps 4.1 and 4.2 share `reviewService.js`, so they went into one backend commit (`31cf04b`) instead of two.
  - The correction control is on the escalation detail sheet. The spam queue detail was not changed, because spam review has no category or severity to correct.
  - Changing category or severity does **not** re-route the complaint or touch existing NGO offers. Routing after a correction is a decision for a later step.
  - `LabelEvent.predicted.ml` is the shadow classifier's label. `predicted.mlModel` says which model produced it.
  - A failed spam label write is logged, not returned as an error, because the reviewer's decision has already been applied.
- **Phase 5 scope notes:**
  - The rule side of the disagreement figure is the extraction label (rule-based, or the LLM when OpenAI answered). The plan asked for rules, LLM and zero-shot to be compared separately. Only one shadow prediction is stored, so the LLM and zero-shot figures are not split out.
  - The plan's agent failure rate and `stopReason` mix are not included. They read `AgentRun`, which Phase 6 creates.
  - `correctionRate` is corrections made in the window divided by complaints scored in the window. The two counts are not from the same set of complaints, so it is an approximation.
  - Each run reads at most `MODEL_HEALTH_SAMPLE_CAP` (default 5000) scored complaints. The snapshot records `sampleCapped` when that limit is hit.
  - PSI is measured against the previous stored window, not the same window last week.
  - The daily check and the alert were not run through a live Redis or worker in this environment. Their tests call the service directly.
- **Phase 6 scope notes:**
  - Nothing runs an agent yet. No code path creates an `AgentRun` of kind `LLM_AGENT` or an `AgentProposal`. The escalation trigger, its approval endpoints and its UI arrive with Phase 7. Until then the agent platform is tested but unused, and it is off by default (`AGENTS_ENABLED=false`).
  - Approval only records the decision. Action handlers that run after approval are a Phase 7 deliverable, so an approved proposal changes nothing yet.
  - The triage agent has two read-only tools: `get_escalation_case` and `list_verified_ngos` (super admin only, up to 20 names). An NGO or volunteer tool role is not defined yet.
  - Routing proposals are checked against the NGO's status at proposal time and again at approval time. Severity changes and spam decisions are outside the triage schema, so the model cannot propose them.
  - The `AgentRun` TTL index applies to existing rows as well. Legacy agent logs now expire 90 days after they were created.
  - CI uses the scripted agent client only. No live OpenAI call has been made, and no agent cost or quality figure has been published.
  - The AI-service step endpoint is stateless. The Backend loop has no live run against the AI service in this environment, so the HTTP path is covered by mocked `aiService` tests, not by an end-to-end run.
- **Phase 7 scope notes:**
  - **Knowledge base sources (7.1) are not verified.** The guides name the organisations they draw on (NDMA India, WHO, Indian Red Cross, Sphere, UNICEF and others) from general knowledge. The document titles and the advice have not been checked against the current issued advisories, and this environment cannot browse. Each guide says so. Check them before any of this is shown as sourced.
  - The retrieval index is built at startup when `RAG_ENABLED` is on. Embedding failures are logged and retrieval returns 503, so the service still starts.
  - The triage agent has its own tool allowlist of six tools. The two Phase 6 tools (`get_escalation_case`, `list_verified_ngos`) remain in the default registry but are not given to this agent.
  - Triage tools take the case from the server context (`complaintId`, set by the job), never from the model. The model cannot point a tool at another case.
  - A proposal target must appear in a tool result from the same run (grounding). A target the model invents is refused, even if it would be VERIFIED.
  - The complaint has no stored emergency flag. The spam guard uses HIGH and CRITICAL severity as its emergency test. Add a flag if the emergency signals should count as well.
  - `REQUEST_CLARIFICATION` changes the status only. It does not attach questions, because the questions belong to Phase 8.
  - `ASSIGN_NGO` uses `offerToEligibleNgo`, a new method. It takes its NGO only from the same ranking as a wave, so VERIFIED, category, capacity and previous-offer rules still apply. It does not reuse the wave code itself.
  - Approval records the decision first, then runs the action. If the action throws, the proposal stays APPROVED with no `actionOutcome`, and the request returns an error. Recovering from that needs a step of its own.
  - A manual re-run is queued under its own job id, so an earlier job for the same escalation does not block it.
  - The proposal card shows citations as copyable values, not links. Citation IDs (complaint, guideline and NGO IDs) have no page to link to yet.
  - No live OpenAI call has been made. CI uses the scripted client, so the agent has not run end to end against the AI service.
- **Phase 10 scope notes:**
  - The report covers the previous UTC day. A second generate for the same day returns the stored report (EXISTS), because `windowStart` is unique.
  - The narrative validator refuses digits and spelled-out English numbers. Hindi number words are not guarded, so a Hindi narrative could state a figure in words.
  - Scheduler and worker branches were not run against live Redis or a worker. Tests call the service and the job builder directly.
  - No live OpenAI call has been made, so the narrative quality of real reports is unknown.
- **Phase 11 scope notes:**
  - Trajectory tests (11.1) use the scripted step client. They check the loop and guards, not model behaviour.
  - The scenario labels (11.2) were written by hand as synthetic cases. They are a regression set for the guards, not a measure of model accuracy.
  - No agent accuracy, safety or latency number has been measured. Metrics exist but have not been run on a live output.
  - Step 11.4 is blocked. It needs a live run against the AI service with a key, and that costs money. It has not been run.
- **Verification at the end of Phases 10–11** (exact results, run in this session):
  - Backend: `npx eslint .` exit 0. `npx vitest run`: 95 of 95 files, 740 of 740 tests. The first full run failed on every file with "Vitest failed to find the runner" before any test executed. A rerun with no change passed, the same first-run flake seen earlier.
  - AI-Service: `ruff check .` passes. `pytest` exit 0, 178 passing tests.
  - Frontend: `npm run lint` exit 0. `npm test`: 15 of 15 files, 101 of 101 tests. `npm run build` succeeds.
- **Phase 12 scope notes:** the case study uses only the rules numbers in `AI-Service/evals/reports/`. It has no agent or LLM figures, and it says so.
- **Open:** step 11.4 (live agent eval results) is blocked. It needs a live run against the AI service with a key, which costs money, and nothing was called here. The plan's remaining steps are done. Nothing has been pushed.
