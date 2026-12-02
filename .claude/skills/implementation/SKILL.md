---
name: implementation
description: Execute an approved plan or a well-defined task in ReliefSync AI — writing and editing code across Backend (Express/Mongoose/BullMQ), Frontend (React/Tailwind/TanStack Query) and AI-Service (FastAPI) in small verified increments, each committed locally as a Conventional Commit.
---

# Implementation — ReliefSync AI

Turn a plan into working, verified code, one atomic step at a time. Read `CLAUDE.md` first. For design work also apply `frontend-design`, for server work `backend-engineering`, and for every commit `git-management`.

## 1. Before the first edit

- Confirm you are on the current branch (`git branch --show-current`). **Never create or switch branches.**
- Run `git -c core.filemode=false status --short` (see `CLAUDE.md` §1.1). Note any pre-existing user modifications. You must not stage, revert or overwrite them.
- Read every file you will change, fully, before editing. Match its existing style.
- For anything bigger than a small fix, have a plan (see the `planning` skill).

## 2. The loop (repeat per step)

1. **Implement the smallest coherent change**: one concern, one commit's worth.
2. **Follow the existing patterns:**
   - Backend: route wiring → controller validation → service logic → repository query. Use the `{ success, message, data }` envelope, `err.status` errors, atomic `findOneAndUpdate`, tenant filters, and config through `src/config/*`.
   - Frontend: add to `api.*` in `services/api.js` → a TanStack hook in `hooks/api/` → a page composed of `components/ui` primitives with design tokens. Handle loading, empty, error and success.
   - AI-Service: a Pydantic-bounded request, a service singleton, the `X-Service-Key` check, the cache that fails open, and the deterministic fallback.
3. **Verify the step:**
   - Backend: `node --check <changed files>`; when behaviour changed, start the server and `curl` the endpoint (success, 400, 401/403, 409).
   - AI-Service: `python -m py_compile <files>`; exercise the endpoint if the service is available.
   - Frontend: `cd Frontend && npm run lint && npm run build`; for visual changes, inspect in a browser (see `frontend-design` §9).
   - Run the automated tests once a test suite exists (see the `testing` skill).
4. **Review your own diff** with `git diff -- <files>`. Remove debug logs, commented-out code, stray formatting changes and unrelated edits.
5. **Commit** following `git-management`: stage by explicit path, check `git diff --cached`, and write a Conventional Commit message.
6. Move to the next step.

## 3. Engineering rules

- Make only the requested change. Note any unrelated problems you spot and report them; don't fix them silently.
- Never weaken safety invariants: emergency-language protection, never-downgrade severity, verified-only routing, atomic claims, idempotent notifications and escalations, tenant isolation, rate limits, helmet/CORS, hashed tokens.
- New env var → `src/config/*` (with a default and bounds) **and** `.env.example`. New endpoint → `api.js`, the hook and the README API table. New state transition → the README lifecycle diagram.
- New dependency → justify it, install it through npm or pip so the lockfile and `requirements.txt` update, and mention it to the user.
- Never touch `.env` files, secrets or generated folders (`node_modules`, `.venv`, `dist`).
- Don't start long-running processes or download ML models unless verification requires it. Stop anything you start.

## 4. When something goes wrong

- If a check fails, fix it before committing. Never commit broken code to "fix later".
- If you discover the plan is wrong, stop and re-plan briefly with the user rather than improvising a large detour.
- If you cannot verify something (for example MongoDB or Redis isn't running), say exactly what was not verified.

## 5. Finish

- Summarise what changed, how each part was verified, and what remains.
- List the commits created (`git log --oneline <start>..HEAD`).
- **Do not push.** Ask for explicit approval before any push.
