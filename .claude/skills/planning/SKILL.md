---
name: planning
description: Plan non-trivial work in ReliefSync AI before writing code — features, refactors, roadmap items, redesigns or multi-service changes spanning Frontend, Backend, workers and AI-Service. Produces a scoped, risk-aware plan broken into small, independently committable steps.
---

# Planning — ReliefSync AI

Use this skill before any change touching more than about two files, more than one service, the complaint state machine, dispatch/matching, auth, or data models. Read `CLAUDE.md` first.

## 1. Understand before proposing

1. **Restate the goal** in one or two sentences: who benefits (citizen, NGO admin/coordinator, volunteer, super admin) and what observable outcome changes.
2. **Map the blast radius** by reading the code; don't guess:
   - Backend: route → controller → service → repository → model, plus any worker, queue or scheduler involved.
   - Frontend: page → hook (`hooks/api/`) → `services/api.js` → `components/ui` primitives.
   - AI-Service: router and service, only if scores, extractions or caching change.
   - Config: new env vars → `src/config/*` and `.env.example`.
   - Docs: README (API table, lifecycle diagram) and `BACKEND_IMPROVEMENT_ROADMAP.md` if a roadmap item is addressed.
3. **Check what already exists.** Search for similar services, hooks and primitives so you extend rather than duplicate.
4. **List the invariants that must hold:** atomic claims, tenant isolation, emergency-language protection, never-downgrade severity, verified-NGO-only routing, idempotent notifications and escalations, Redis fail-open, and the AI service staying decision-free.
5. **Ask the user only about real decisions** (product behaviour, trade-offs and scope). Resolve everything else from the code and conventions.

## 2. Plan format

Write the plan in chat (not in a file, unless the user asks) using this structure:

```
Goal: …
Scope: in / out
Affected areas: Backend (files) · Frontend (files) · AI-Service (files) · Config · Docs
Design: data model changes, API contract (method, path, request, response, errors), UI states, job flow
Risks & invariants: concurrency, security, migrations, backward compatibility
Steps (each = one atomic Conventional Commit):
  1. feat(backend): add X field + index to Model        — verify: node --check, start server
  2. feat(backend): validate + expose PATCH /api/...    — verify: curl 200/400/403/409
  3. feat(frontend): add api.x + useX hook              — verify: lint/build
  4. feat(ui): build X panel with loading/empty/error   — verify: browser at 360/768/1440
  5. docs: document endpoint in README
Validation: how the whole change is verified end to end
Open questions: …
```

## 3. Step-sizing rules

- Each step is **one logical change that leaves the app working**: it builds, starts and does not break existing flows. This is what makes the commit count meaningful.
- Order steps by dependency: model → repository → service → controller/route → API client → hook → UI → docs.
- Separate refactors from behaviour changes. Separate tests (once a harness exists) into their own `test(...)` commits.
- Typical sizes: a small fix is 1–3 commits, a feature is 5–15, and a roadmap epic (tests, CI, Docker, OpenAPI) is 15–40. Never pad steps to hit a number.

## 4. Roadmap alignment

When working from `BACKEND_IMPROVEMENT_ROADMAP.md`, follow its recommended order: tests → CI → Docker → API docs → validation/errors → monitoring → pagination/deploy reliability → product features → CD. Note which checklist items a plan completes. Only tick them when they are actually done and verified.

## 5. Hand-off

- Present the plan and wait for approval when the change is large, risky (auth, dispatch, data migrations) or ambiguous. For small, clear tasks, state the brief plan and proceed.
- Then follow the `implementation` skill step by step, committing after each step via `git-management`.
- Never create branches; all work happens on the current branch.
