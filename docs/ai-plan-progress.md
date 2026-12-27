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
| 0 | Security and state-machine fixes (Backend) | 🔄 (0.1 done) |
| 1 | AI safety fixes | ⏳ |
| 2 | Evaluation harness and CI gate | ⏳ |
| 3 | LLMOps | ⏳ |
| 4 | Human review feedback | ⏳ |
| 5 | Drift monitoring | ⏳ |
| 6 | Agent platform | ⏳ |
| 7 | Escalation triage agent | ⏳ |
| 8 | Citizen clarification agent | ⏳ |
| 9 | NGO ops assistant | ⏳ |
| 10 | Situation report agent | ⏳ |
| 11 | Agent evals and red-team | ⏳ |
| 12 | Presentation | ⏳ |

---

## Step log

| Step | Change | Status | Commit | Validation |
| :--- | :--- | :--- | :--- | :--- |
| 0.1 | Screen clarification answers (spam and duplicate) before reprocessing | ✅ | see git log: `fix(complaints): screen clarification text before reprocessing` | See below |

### Step 0.1 details

- **Reproduction first.** `Backend/tests/integration/publicComplaint.clarify.test.js` was written before the fix. It failed with `screenComplaintText` called 0 times, which confirmed that a clarification skipped spam screening.
- **Fix.** `submitClarification` in `Backend/src/services/complaintService.js` now screens the merged text and runs the semantic duplicate check. The complaint is re-processed only when the spam decision is ALLOW and no duplicate is found. Otherwise the status comes from `getStatusFromSpamDecision` (BLOCK → `BLOCKED`, HOLD → `REVIEW_REQUIRED`), or `REVIEW_REQUIRED` for a possible duplicate.
- **Spam fields.** The clarification update stores the spam and duplicate status fields. The embedding and ML audit fields are not stored on this path, which is a known gap to close in step 0.2 or later.
- **Deviation from the plan.** The plan lists a separate `test(...)` commit for the failing test. CLAUDE.md §1 requires every commit to build and run on its own, so the test and fix are in one commit.

#### Validation (Backend, 2026-12-28)
- `npx vitest run tests/integration/publicComplaint.clarify.test.js tests/integration/complaints.pipeline.test.js`: 8 of 8 pass.
- `npm run lint`: exit 0.
- `npm test`: 52 files, 462 of 462 tests pass. Before the fix the new test failed (1 failing), and the other 461 passed.
- Not run: AI-Service tests (no changes there), Frontend (no changes there), and any live AI service or Redis.

---

## Environment notes

- The Backend needed `npm ci` before the first test run. The npm output warned that some postinstall scripts were not allowed to run (including `mongodb-memory-server`). The integration tests still ran against the in-memory MongoDB.

## Open items

- **Commit `17b0307` includes an unrelated staged change.** The index already held a rename `CLAUDE.md → .claude/CLAUDE.md` (0 lines changed) before this session. The step 0.1 commit picked it up because the index was not cleared first. Fixing it means rewriting local history (amend or reset), which needs owner approval, so it is left as is for now. The commit is local only and not pushed.

- `docs/ai-implementation-plan.md` is still untracked. It is the owner's document, so it has not been committed. Waiting for approval to commit it as `docs(docs): redesign ai plan around guarded agents`.
- `.claude/CLAUDE.md` has the §12 and §3 edits from the plan redesign, and they are not committed.
- The clarification path does not store the ML audit fields yet. Step 0.2 is the next place to address that.
