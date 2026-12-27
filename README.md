<div align="center">

# ReliefSync AI

**AI-assisted disaster relief coordination: from a citizen's first message to a volunteer at the door, safe, auditable and human-led.**

React 19 · Express 5 · FastAPI · MongoDB · Redis / BullMQ

[Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing) · [Deployment](#deployment)

<img src="docs/screenshots/landing.png" alt="ReliefSync AI landing page" width="100%" />

</div>

## How it works

Requests for help during a flood or fire arrive as messy free text, in several languages, often duplicated, sometimes spam. ReliefSync AI takes a plain-language report from anyone, **with no account**, and:

1. **Screens** it for spam. A model alone never blocks an emergency-sounding report.
2. **Detects duplicates**, both exact copies and reworded ones.
3. **Extracts** what is needed, how many people and which skills.
4. **Classifies** category and severity. Severity can be raised automatically, never silently lowered.
5. **Offers** the case to **verified** NGOs in ranked waves until one accepts.
6. **Matches** volunteers and tracks progress in the field.
7. **Notifies** everyone, and **escalates** to a human when automation reaches a dead end.

The citizen follows the whole journey with a private tracking token.

## Features

### Citizens (no account needed)
- Report an emergency in plain English or Hindi, with an optional landmark and opt-in location sharing.
- Report drafts survive a refresh or a failed send.
- Track the case on a status timeline with a private token, and answer clarification questions there.
- Browse a searchable directory of verified NGOs, filtered by type of help.

### NGO admins and coordinators
- Register an NGO; it receives cases only after platform verification.
- Overview of urgent items, headline numbers and response-time metrics.
- Case offers sorted by severity and expiry, with countdowns, full case detail and accept / reject.
- Needs matching: volunteers ranked by skills, availability and reliability.
- Volunteer roster with availability, workload and reliability; assignment tracking.
- Field reports from text or PDF with automatic summaries.
- Routing settings: types of help, service areas, optional service centre and radius, capacity and response time.
- Operations assistant (optional agent) that answers questions about the NGO's own data, with citations.

### Volunteers (phone first)
- Availability switch, offers with severity and countdown, one-tap accept / decline.
- Task list with a progress log that the NGO and citizen can follow.
- Opt-in SMS alerts.

### Platform super admin
- NGO verification queue.
- Review queue for suspected spam and borderline reports.
- Escalations with reason codes, and approval of AI triage proposals.
- Platform analytics and system health (queues, failed jobs, AI latency, error rate).
- AI quality page: AI calls, cost, latency, fallback rate and model drift checks.
- Audit log of notification deliveries and agent decisions.
- Daily situation reports (optional agent).

### AI pipeline
| Step | How | If unavailable |
| :--- | :--- | :--- |
| Spam screening | Rules + BERT spam classifier | Rules only |
| Exact duplicates | Atomic Redis claim | Database check |
| Reworded duplicates | `multilingual-e5` embeddings | Skipped |
| Extraction | OpenAI `gpt-4o-mini` | Rule-based extraction |
| Category and severity | Rules + zero-shot mDeBERTa | Rules only |

Human corrections to classifications are stored as labels for evaluating the models.

### AI agents (all off by default)
| Agent | What it does | Guardrail |
| :--- | :--- | :--- |
| Escalation triage | Proposes a next step for a stuck case | Runs only after super admin approval |
| Citizen clarification | Asks up to 3 questions about missing facts | Does not change case status |
| NGO ops assistant | Cited answers to one NGO | Scoped to that NGO |
| Situation report | Daily platform summary | Read-only |

Agents use read-only tools with limits on steps, tool calls, tokens and time. If one fails, the normal flow is unaffected.

### Platform
- **Routing:** waves to verified NGOs ranked by type of help, area, distance, capacity and reliability; expired offers are redispatched; atomic claims prevent double acceptance.
- **Live updates:** server-sent events scoped to each user, with polling fallback.
- **Notifications:** idempotent outbox with retries; console, in-app, email and SMS channels (SMS is off by default, with a daily cap and a mock provider).
- **Accounts:** JWT access tokens, rotating refresh sessions, password reset, email verification, role-based access.
- **Safety and privacy:** tracking tokens stored only as hashes, location is opt-in and never shown in public tracking, validated input, rate limits, redacted logs.
- **Accessible UI:** WCAG AA colours, keyboard support, responsive from 360px.

## Screenshots

*Demo data from a local seed.*

| Report | Track |
| :---: | :---: |
| <img src="docs/screenshots/report.png" alt="Report form" /> | <img src="docs/screenshots/tracking.png" alt="Tracking timeline" /> |
| **NGO overview** | **Case offers** |
| <img src="docs/screenshots/ngo-overview.png" alt="NGO overview" /> | <img src="docs/screenshots/ngo-case-offers.png" alt="NGO case offers" /> |
| **Platform analytics** | **Escalations** |
| <img src="docs/screenshots/admin-analytics.png" alt="Super admin analytics" /> | <img src="docs/screenshots/admin-escalations.png" alt="Escalations queue" /> |

<p align="center">
<img src="docs/screenshots/mobile-volunteer-home.png" alt="Volunteer home on a phone" width="30%" />
<img src="docs/screenshots/mobile-volunteer-offers.png" alt="Volunteer offers on a phone" width="30%" />
<img src="docs/screenshots/mobile-volunteer-tasks.png" alt="Volunteer tasks on a phone" width="30%" />
</p>

## Architecture

**Express owns every business decision and database write. The FastAPI service only returns scores and extractions.**

```mermaid
graph TD
    UI["React SPA<br/>public · NGO · volunteer · admin"] -->|HTTPS + event stream| API["Express 5 API"]
    API -->|all writes| Mongo[("MongoDB")]
    API -->|X-Service-Key| AI["FastAPI AI service"]
    API -->|cache · jobs · events| Redis[("Redis / BullMQ")]
    Redis --> Workers["Workers<br/>expiry · redispatch · notifications · escalation"]
    Workers --> Mongo
```

### Complaint lifecycle

`Complaint.status` is a strict state machine.

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED
    SUBMITTED --> BLOCKED: spam-screened out
    SUBMITTED --> REVIEW_REQUIRED: borderline spam or policy conflict
    SUBMITTED --> DUPLICATE: matches an existing case
    SUBMITTED --> PROCESSING: passed spam and duplicate checks
    PROCESSING --> NEEDS_CLARIFICATION: required facts missing
    PROCESSING --> READY_FOR_ROUTING: category and severity resolved
    READY_FOR_ROUTING --> NGOS_NOTIFIED: wave 1 offers sent
    NGOS_NOTIFIED --> NGOS_NOTIFIED: wave expired, next wave opened
    NGOS_NOTIFIED --> NGO_ACCEPTED: an NGO claims the case
    NGO_ACCEPTED --> VOLUNTEER_MATCHING: ranked volunteer offers sent
    VOLUNTEER_MATCHING --> PARTIALLY_ASSIGNED
    VOLUNTEER_MATCHING --> FULLY_ASSIGNED
    PARTIALLY_ASSIGNED --> FULLY_ASSIGNED
    FULLY_ASSIGNED --> IN_PROGRESS
    IN_PROGRESS --> RESOLVED
    NGOS_NOTIFIED --> [*]: no eligible NGO, escalated
    VOLUNTEER_MATCHING --> [*]: no eligible volunteer, escalated
    SUBMITTED --> REJECTED_AS_SPAM
    PROCESSING --> CANCELLED
```

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4, Vite |
| Backend | Node.js 20+, Express 5, Mongoose 9, zod 4, BullMQ 5, pino, Swagger UI |
| AI service | Python 3.11+, FastAPI, PyTorch, Transformers, sentence-transformers, OpenAI SDK |
| Data | MongoDB (Atlas), Redis (Upstash) |
| Quality | Vitest, pytest, Playwright, ESLint, oxlint, ruff, GitHub Actions, Docker |

```
Frontend/     React SPA
Backend/      Express API, BullMQ workers, agents, OpenAPI spec
AI-Service/   FastAPI ML service and offline evals
docs/         Screenshots
.github/      CI workflows
```

## Getting started

**Prerequisites:** Node.js 20+, Python 3.11+, MongoDB and Redis (local or Docker). An OpenAI API key and SMTP credentials are optional.

### Docker Compose

```bash
cp .env.compose.example .env        # set JWT_SECRET, JWT_REFRESH_SECRET (different) and AI_SERVICE_API_KEY
docker compose up --build           # API on http://localhost:5000
docker compose --profile seed run --rm seed-admin   # super admin from SUPER_ADMIN_* in .env
docker compose --profile seed run --rm seed-demo    # optional demo NGO, admin and volunteer
cd Frontend && npm install && npm run dev            # http://localhost:5173
```

> A full `docker compose up --build` has not yet been verified in the development environment.

### Run each service yourself

```bash
# Install
cd Backend && npm install
cd ../AI-Service && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd ../Frontend && npm install

# Copy each .env.example to .env and fill it in, then seed
cd Backend && node scripts/createDemoData.js && node scripts/createSuperAdmin.js

# Run, each in its own terminal
redis-server
cd AI-Service && uvicorn main:app --reload --port 8000
cd Backend && npm run dev
cd Backend && npm run worker
cd Backend && npm run escalation-worker
cd Frontend && npm run dev
```

On Windows, activate the virtual environment with `.venv\Scripts\Activate.ps1`. The first AI request downloads the models, so it can be slow.

Every variable is documented in [`Backend/.env.example`](Backend/.env.example), [`AI-Service/.env.example`](AI-Service/.env.example) and [`.env.compose.example`](.env.compose.example).

## Testing

```bash
cd Backend    && npm run lint && npm test
cd AI-Service && ruff check . && pytest
cd Frontend   && npm run lint && npm test && npm run build
cd Frontend   && npm run e2e     # against a running stack
```

Tests use an in-memory database and stubbed AI, so they need no real services or model downloads. CI also runs dependency audits and a secret scan.

**Model quality** is measured offline on synthetic data with a CI regression gate. The rules-only baseline on 150 complaints has CRITICAL recall 0.611 and category accuracy 0.467, which is still weak. The LLM and zero-shot systems have not been measured. Dated reports are in [`AI-Service/evals/reports/`](AI-Service/evals/reports/).

## Deployment

Frontend on Vercel; API, two workers and the AI service on Render; MongoDB Atlas; Upstash Redis.

1. Create the Atlas cluster and the Upstash database.
2. On Render, create a web service for `Backend/` (`npm start`, health check `/api/health/ready`), two background workers (`npm run worker`, `npm run escalation-worker`) and a web service for `AI-Service/` (`uvicorn main:app --host 0.0.0.0 --port $PORT`, health check `/ready`). Use the same `AI_SERVICE_API_KEY` for the API and AI service.
3. On Vercel, import `Frontend/` and set `VITE_API_URL` to your API URL plus `/api`.
4. Set the API's `FRONTEND_URL` to the Vercel URL, redeploy, and run the seed scripts once.

## API

Interactive docs are served at **`/api/docs`** (set `API_DOCS_ENABLED=true` in production). All routes are under `/api`.
