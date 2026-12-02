---
name: code-review
description: Project-specific code review for ReliefSync AI changes — reviews local diffs or commits across Backend, Frontend and AI-Service for correctness, concurrency, security, tenant isolation, AI-safety invariants, performance, design-system adherence and convention compliance, then reports prioritised findings.
---

# Code Review — ReliefSync AI

Review changes like a staff engineer who knows this system's failure modes. Read `CLAUDE.md` first.

## 1. Scope the review

- Default target: uncommitted work (`git diff` plus `git diff --cached`) or the commits made in this session (`git log --oneline`, then `git show <sha>`).
- **Ignore mode-only noise:** use `git -c core.filemode=false diff` (the repository sits on NTFS; see `CLAUDE.md` §1.1).
- Read the full changed files and their direct callers, not just the hunks.

## 2. What to check, in priority order

### Critical: correctness and data integrity
- **Race conditions:** state changes must be conditional atomic updates (`findOneAndUpdate` filtering on the current `status`), not read-then-write. Two NGOs or volunteers must never both claim the same case or seat. A `null` result must map to 409.
- **Idempotency:** BullMQ job handlers, redispatch sweeps, notification sends and escalation creation must be safe to retry. Look for the unique or partial unique indexes and `11000` handling.
- **State machine:** `Complaint.status` transitions must follow the defined lifecycle. Check for missing terminal or edge states.
- **Async bugs:** missing `await`, unhandled promise rejections, `forEach` with async callbacks, errors swallowed in `catch {}`.
- **Schema changes:** do existing documents stay valid? Are indexes added or needed?

### Critical: security
- Every non-public route has `protect` + `requireRole`, NGO routes have `requireNgoMembership`, and super-admin routes have `requireSuperAdmin`.
- **Tenant isolation** happens in the query filter (`ngoId: req.user.ngoId`), not after fetching. Look for IDOR through `:id` params.
- Input validation: type checks (NoSQL `$`-operator injection), enum whitelists, length and array caps, ObjectId validation.
- No tokens, hashes, passwords, secrets or PII in responses or logs. `select: false` fields aren't re-exposed. The raw guest tracking token is never stored.
- Rate limits, helmet, CORS, the refresh-cookie flags and the AI `X-Service-Key` check (`hmac.compare_digest`) are intact. No secrets or `.env` files in the diff.

### Critical: AI-safety policy
- A model can never alone block emergency language or auto-downgrade severity. Only verified NGOs are routed to. ML audit fields are preserved. The AI service makes no business decisions or DB writes. Fallbacks exist when OpenAI, the models or Redis are unavailable.

### Important: reliability and performance
- Redis and the AI service fail open or degrade (timeouts, fallbacks) instead of failing submissions.
- Queries have supporting indexes, projections, `.lean()` where appropriate and bounded limits. No N+1 `populate` in loops and no unbounded lists.
- Long work is off the request path (BullMQ). Workers keep their graceful shutdown.
- Frontend: no request waterfalls, correct query keys, invalidation after mutations, and no unnecessary re-renders of large lists.

### Important: frontend quality (see the `frontend-design` skill)
- Uses `components/ui` primitives and theme tokens: no hard-coded colours, no new fonts, no gradients, heavy shadows or nested cards.
- Loading, empty, error and success states exist. Forms validate and prevent double submits.
- Accessibility: labels tied to inputs, keyboard operability, visible focus, `aria-label` on icon buttons, no colour-only meaning, reduced motion respected.
- Responsive at 360, 768 and 1440 widths.
- Data access goes only through `hooks/api` → `services/api.js`.

### Nit: conventions and maintainability
- Layering (route → controller → service → repository), the response envelope, `err.status` errors, ESM `.js` imports, config via `src/config/*`.
- `.env.example`, README API table and lifecycle diagram updated when relevant.
- Dead code, debug logs, duplicated logic that should reuse an existing helper, unclear names.
- Commit hygiene: atomic, Conventional Commit messages, nothing unrelated staged.

## 3. Verify before reporting

For each candidate finding, confirm it against the actual code by tracing the caller, model or index. Drop anything you cannot substantiate, or label it clearly as "possible" with the condition that would make it real. Run cheap checks where useful: `node --check`, `npm run lint`, `npm run build`, `python -m py_compile`.

## 4. Report format

Rank findings most-severe first:

```
[CRITICAL|IMPORTANT|NIT] file:line — one-line summary
  Scenario: concrete input/state → wrong result
  Fix: specific suggestion
```

End with a short verdict: ready to commit, ready after fixes, or needs rework. Do not modify code during a review unless the user asks for fixes. If they do, apply each fix as its own Conventional Commit (`fix(scope): …`).
