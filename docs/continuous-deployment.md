# Proposal: staged continuous deployment with manual approval

Status: **proposal, not implemented.** Nothing in this repository deploys automatically today. This document describes what would be added, in which order, and what it needs from the team. It is written for whoever owns the Render and Vercel accounts.

## Where we are

| Piece | Today |
| :--- | :--- |
| CI | GitHub Actions run lint, tests and build for Backend, AI-Service and Frontend, plus dependency and secret scanning, on every pull request and push to `main`. The workflows have not been run on GitHub yet. |
| Containers | `Backend/Dockerfile`, `AI-Service/Dockerfile` and `docker-compose.yml` exist but have never been built. |
| Hosting | Frontend on Vercel, API + two workers + AI service on Render, MongoDB Atlas, Upstash Redis, all deployed by hand. |
| Health | `/api/health/live`, `/api/health/ready` (MongoDB) and the AI service's `/ready` exist and are documented in `docs/runbook.md`. |

## Proposed flow

```
pull request ──▶ CI (lint, unit, integration, build, audit)
       │
merge to main ──▶ build images once, tag with the commit SHA, push to a registry
       │
       ├─▶ deploy to STAGING automatically
       │      ├─ run DB index sync (Mongoose syncIndexes) in a one-off job
       │      ├─ wait for /api/health/ready and AI /ready
       │      └─ run the Playwright smoke suite (Frontend/e2e) against staging
       │
       └─▶ PRODUCTION: GitHub Environment "production" with required reviewers
              ├─ a person approves the exact SHA that passed staging
              ├─ deploy API, then workers, then AI service (same image tags)
              ├─ wait for readiness; abort on failure
              └─ smoke test the public paths (report, track) with a test flag
```

### Why these choices

- **One build, many deploys.** The image that passed staging is the one that reaches production, identified by commit SHA, so "works on staging" means something.
- **Manual approval for production.** A relief platform going down during an incident is worse than a delayed release. GitHub Environments give an auditable approval with named reviewers and no extra tooling.
- **Readiness gates, not sleeps.** The probes added in Phase 9 already say when an instance can take traffic.
- **Workers after the API.** Workers and the API share models; deploying the API first means new code never reads documents written by a newer worker it does not understand.

## What it needs

1. **A staging environment**: a second Render group and Vercel preview with its own Atlas cluster (or database) and Upstash database. Staging data must be synthetic; never copy production data.
2. **Secrets in GitHub Environments**: `RENDER_API_KEY` (or deploy hooks), `VERCEL_TOKEN`, staging URLs. Production secrets stay in Render/Vercel, not in GitHub.
3. **A container registry**: GitHub Container Registry is the simplest (free for this scale).
4. **Smoke test data**: a seeded verified NGO and demo accounts on staging (the existing `createDemoData.js`), and a way to mark smoke-test complaints so they are not routed to real NGOs in production (for example a header honoured only with a test key).
5. **Rollback**: Render keeps previous deploys; the runbook should name who can roll back and how. Schema changes must stay backward compatible for one release so a rollback never meets a document it cannot read.

## Rollout plan

| Step | Change | Risk |
| :--- | :--- | :--- |
| 1 | Run the existing CI on GitHub and fix anything that only fails there | None to users |
| 2 | Build and push images on merge (no deploy) | None |
| 3 | Auto-deploy to staging + readiness wait + Playwright smoke | Staging only |
| 4 | Production environment with required reviewers, deploying the staged SHA | Controlled; first runs supervised |
| 5 | Optional: database backup job before each production deploy (`Backend/scripts/backupMongo.sh`) | Adds a few minutes |

## Decisions needed from you

- Who are the production approvers (at least two people, so one absence does not block a fix)?
- Budget for a staging environment on Render and Atlas.
- Whether the AI service should deploy on every release or only when `AI-Service/` changes (model images are large and slow to start).
