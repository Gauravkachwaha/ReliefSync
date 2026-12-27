<div align="center">

# ReliefSync AI

**From a citizen's first message to a volunteer at the door: AI-assisted relief coordination that stays safe, auditable and human-led.**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](#tech-stack)
[![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)](#tech-stack)
[![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](#tech-stack)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11%2B-005571?style=flat-square&logo=fastapi&logoColor=white)](#tech-stack)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?style=flat-square&logo=mongodb&logoColor=white)](#tech-stack)
[![Redis](https://img.shields.io/badge/Redis-BullMQ%20%2B%20cache-DC382D?style=flat-square&logo=redis&logoColor=white)](#testing-and-quality)
[![Tests](https://img.shields.io/badge/tests-backend%20%C2%B7%20AI%20%C2%B7%20frontend%20%C2%B7%20e2e-2D6B45?style=flat-square)](#testing-and-quality)

[Product tour](#product-tour) · [Features](#key-features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing-and-quality) · [Operations](#operations) · [Deployment](#deployment) · [API](#api-overview)

<img src="docs/screenshots/landing.png" alt="ReliefSync AI public landing page with a 'Report an emergency' call to action and a three-step explanation of how it works" width="100%" />

</div>

---

## Contents

- [Why ReliefSync AI](#why-reliefsync-ai)
- [Product tour](#product-tour)
- [Key features](#key-features)
- [Architecture](#architecture)
- [AI pipeline and agents](#ai-pipeline-and-agents)
- [Complaint lifecycle](#complaint-lifecycle)
- [Safety, privacy and security](#safety-privacy-and-security)
- [Tech stack](#tech-stack)
- [Design system](#design-system)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Testing and quality](#testing-and-quality)
- [Operations](#operations)
- [Deployment](#deployment)
- [API overview](#api-overview)
- [Roadmap](#roadmap)
- [Contributing](#contributing)

---

## Why ReliefSync AI

During a flood, a fire or a local crisis, requests for help arrive as messy free text, often in several languages, often duplicated, sometimes spam. Relief organisations lose precious minutes reading, sorting and phoning around.

ReliefSync AI takes a plain-language report from anyone, with **no account needed**, and moves it through an automated pipeline that keeps people in charge:

1. **Screen** for spam with rules plus a BERT model. Emergency language is **never auto-blocked** by a model.
2. **Deduplicate**: exact copies through an atomic Redis claim, reworded ones through multilingual sentence embeddings.
3. **Extract** the facts (what is needed, how many people, which skills) with an LLM, falling back to deterministic rules if the LLM is unavailable.
4. **Classify** category and severity by blending rules with a zero-shot model. Severity may be raised automatically but is **never silently lowered**.
5. **Offer** the case to **verified** NGOs in ranked waves, by type of help, area, distance, capacity and response commitment. If nobody accepts in time, the next wave opens.
6. **Match** volunteers once an NGO accepts, rank them, and track progress in the field.
7. **Notify** everyone through an idempotent outbox (email, in-app, optional SMS), and **escalate** to a human coordinator, with a reason, when automation reaches a dead end.

The citizen follows the whole journey with a private tracking token. Every automated decision is logged, so each case can be audited end to end.

---

## Product tour

Four audiences, one design system. *All screenshots show demo data from a local seed.*

### For citizens: report and track, no account needed

<table>
<tr>
<td width="62%" valign="top">
<img src="docs/screenshots/report.png" alt="Report form with a free-text description, an optional landmark field and an opt-in 'Share my current location' control" />
<p align="center"><sub><b>Report an emergency.</b> Plain language in English or Hindi, an optional landmark, opt-in location sharing with clear consent, and a draft that survives a refresh or a failed send.</sub></p>
</td>
<td width="38%" valign="top">
<img src="docs/screenshots/mobile-landing.png" alt="Landing page on a phone" />
<p align="center"><sub><b>Built for phones first.</b> Large targets and one clear call to action.</sub></p>
</td>
</tr>
<tr>
<td width="62%" valign="top">
<img src="docs/screenshots/tracking.png" alt="Tracking page with a vertical progress timeline: report received, checked, sent to NGOs, NGO accepted, volunteers being assigned" />
<p align="center"><sub><b>Track a report.</b> A timeline that mirrors the real case status, in plain words, with the severity and a short summary. Clarification questions can be answered here.</sub></p>
</td>
<td width="38%" valign="top">
<img src="docs/screenshots/mobile-tracking.png" alt="Tracking timeline on a phone" />
<p align="center"><sub>The same timeline on a phone. The private token is sent in a header and never appears in a URL.</sub></p>
</td>
</tr>
</table>

<p align="center">
<img src="docs/screenshots/ngo-directory.png" alt="Directory of verified NGOs with search and a type-of-help filter" width="80%" />
<br/><sub><b>Verified NGO directory.</b> Search by name or area and filter by type of help. Only organisations verified by the platform team appear.</sub>
</p>

### For NGO teams: act on what matters first

<p align="center">
<img src="docs/screenshots/ngo-overview.png" alt="NGO overview with a 'needs attention' strip, headline numbers and the most urgent waiting offers" width="100%" />
<br/><sub><b>Overview.</b> A needs-attention strip appears only when something is urgent, followed by headline numbers, the most urgent waiting offers and response-time metrics.</sub>
</p>

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/screenshots/ngo-case-offers.png" alt="Case offers queue sorted by severity with countdown timers and Accept/Reject actions" />
<p align="center"><sub><b>Case offers.</b> Sorted by severity, then expiry, with a severity rail, live countdowns and one-click accept (reject asks for confirmation).</sub></p>
</td>
<td width="50%" valign="top">
<img src="docs/screenshots/ngo-case-detail.png" alt="Case detail sheet with the full report, type of help, location, staff needed and match score" />
<p align="center"><sub><b>Case detail.</b> The full report, type of help, location, staff needed and match score, without leaving the queue.</sub></p>
</td>
</tr>
</table>

<p align="center">
<img src="docs/screenshots/ngo-volunteers.png" alt="Paginated volunteer roster with search, availability filter, workload and reliability" width="80%" />
<br/><sub><b>Volunteer roster.</b> Paginated and searchable, with availability, workload and reliability at a glance. Registration happens in a side sheet.</sub>
</p>

### For volunteers: one-tap responses in the field

<table>
<tr>
<td width="33%" valign="top"><img src="docs/screenshots/mobile-volunteer-home.png" alt="Volunteer home on a phone with the availability switch and counts of offers and tasks" /><p align="center"><sub><b>Home.</b> Availability switch first, then offers, tasks and optional SMS alerts.</sub></p></td>
<td width="33%" valign="top"><img src="docs/screenshots/mobile-volunteer-offers.png" alt="Volunteer offers on a phone with severity, countdown and large Accept/Decline buttons" /><p align="center"><sub><b>Offers.</b> Severity, countdown, distance-aware match and two large buttons.</sub></p></td>
<td width="33%" valign="top"><img src="docs/screenshots/mobile-volunteer-tasks.png" alt="Volunteer tasks on a phone with a progress log and a note field" /><p align="center"><sub><b>Tasks.</b> A progress log the NGO and the citizen can follow.</sub></p></td>
</tr>
</table>

### For platform coordinators: oversight without noise

<p align="center">
<img src="docs/screenshots/admin-analytics.png" alt="Super admin platform overview with headline numbers, NGO network figures and operations metrics with NGO, severity and period filters" width="100%" />
<br/><sub><b>Platform overview.</b> Headline numbers, the NGO network, response and workload metrics filterable by NGO, severity and period, and a system-health panel for queues, AI latency and error rate.</sub>
</p>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/admin-ngo-verification.png" alt="NGO verification queue with pending, verified and rejected tabs" /><p align="center"><sub><b>NGO verification.</b> Only verified NGOs are ever offered cases.</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/admin-escalations.png" alt="Escalations queue filtered by reason with an urgent case at the top" /><p align="center"><sub><b>Escalations.</b> Cases automation could not place, with a reason and a resolution note.</sub></p></td>
</tr>
</table>

<p align="center">
<img src="docs/screenshots/mobile-ngo-offers.png" alt="NGO case offers on a phone shown as stacked rows" width="30%" />
<br/><sub>Every operational table turns into a readable stacked list on phones; navigation becomes a drawer.</sub>
</p>

---

## Key features

<table>
<tr>
<td width="50%" valign="top">

### Safety-first AI triage
- Rule engine plus a pretrained BERT spam classifier. **A model alone can never block an emergency-sounding report.**
- Exact duplicates are claimed atomically in Redis (`SET NX EX`), with a database fallback. Reworded duplicates are caught by `multilingual-e5` embeddings.
- LLM field extraction (OpenAI `gpt-4o-mini`) with a deterministic rule-based fallback.
- Category and severity blend rules with a zero-shot mDeBERTa model. Severity is never silently lowered, and the model's opinion is kept for audit even when rules win.

</td>
<td width="50%" valign="top">

### Routing and matching
- Wave-based dispatch to **verified** NGOs only, ranked by type of help, service area, capacity, response commitment and reliability.
- **Optional location matching.** With opt-in coordinates on both sides, nearer NGOs and volunteers rank higher (haversine, no third-party geocoding). Without coordinates the ranking is exactly the text-based one.
- Offer expiry and redispatch sweeps run as background jobs. Atomic claims mean two NGOs or two volunteers can never take the same case.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Live coordination
- An authenticated **server-sent event stream** pushes offer, case, assignment and escalation events to the right people only: an NGO sees its own events, a volunteer their own, a coordinator platform events.
- The app refetches exactly what changed, reconnects with backoff, and falls back to 30-second polling if the stream is unavailable.
- Redis pub/sub relays events from workers and other API instances.

</td>
<td width="50%" valign="top">

### Accounts and access
- Short-lived JWT access tokens plus rotated, hashed refresh sessions in an HttpOnly cookie. Replaying a used refresh token is rejected.
- **Password reset** with hashed, single-use, 30-minute links that never reveal whether an email is registered, and that sign the account out everywhere.
- Optional **email verification** with a gentle in-app reminder.
- Role-based access (super admin, NGO admin, coordinator, volunteer) enforced on every route, with tenant isolation in every query.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Operations insight
- NGO and platform **operations metrics**: offer response time (median and 90th percentile), unresolved cases by severity, overdue assignments and failed notifications, with severity and 24 h / 7 d / 30 d filters.
- A **system-health** view of queue depth, failed jobs, AI latency, stuck notifications and the 5xx rate, with plain-language alerts.
- A full audit trail of AI agent runs and notification deliveries.

</td>
<td width="50%" valign="top">

### Notifications
- An **idempotent outbox**: the same event never sends two alerts, failed deliveries retry, and stuck ones are requeued.
- Pluggable channels behind one interface: console, in-app, email (SMTP) and **SMS**.
- SMS only goes to volunteers who opted in (consent is timestamped), with a daily cost cap and provider delivery receipts. A mock provider runs the whole path until a vendor is chosen.

</td>
</tr>
</table>

---

## Architecture

**Express owns every business decision and every database write. The FastAPI service only returns scores and extractions.** That boundary keeps AI models swappable and testable in isolation, and keeps safety rules where they can be reviewed.

```mermaid
graph TD
    classDef client fill:#FBEEE8,stroke:#B5492F,color:#171612;
    classDef server fill:#171612,stroke:#171612,color:#FAF9F5;
    classDef data fill:#E8F3EC,stroke:#2D6B45,color:#171612;
    classDef ai fill:#EAF1FA,stroke:#2F5E9E,color:#171612;
    classDef worker fill:#FDF1E2,stroke:#9A4500,color:#171612;

    Citizen["Public site<br/>report · track · NGO directory"]:::client
    NGO["NGO app<br/>offers · matching · roster · settings"]:::client
    Vol["Volunteer app<br/>offers · tasks · availability"]:::client
    Admin["Coordinator console<br/>verification · spam · escalations · health"]:::client

    API["Express 5 API<br/>auth · validation · routing · matching · SSE"]:::server
    Mongo[("MongoDB<br/>complaints · offers · assignments · audit")]:::data
    Redis[("Redis<br/>BullMQ queues · AI cache · dedupe claims · event relay")]:::data
    AI["FastAPI AI service<br/>spam · embeddings · classifier · LLM extraction"]:::ai
    Workers["BullMQ workers<br/>offer expiry · redispatch · notifications · escalation"]:::worker

    Citizen -->|HTTPS / JSON| API
    NGO -->|HTTPS / JSON + event stream| API
    Vol -->|HTTPS / JSON + event stream| API
    Admin -->|HTTPS / JSON + event stream| API

    API -->|all writes| Mongo
    API -->|X-Service-Key| AI
    API -->|jobs · cache · pub/sub| Redis
    Redis -->|jobs| Workers
    Workers -->|state changes| Mongo
    Workers -->|events| Redis
```

| Component | Responsibility | Runs as |
| :--- | :--- | :--- |
| `Frontend/` | React SPA for all four audiences | Static site (Vercel) |
| `Backend/server.js` | REST API, validation, business rules, event stream | Web service |
| `Backend/src/workers/reliefBackgroundWorker.js` | Offer expiry, redispatch, notification delivery and requeue, health checks | Background worker |
| `Backend/src/workers/escalationWorker.js` | Escalation sweeps | Background worker |
| `AI-Service/` | Spam, embeddings, classification, extraction, summaries | Internal web service |

---

## AI pipeline and agents

Deterministic rules run first on every report. Models add signal and can raise severity. They never lower it, and they never make a routing decision. The agents sit beside the pipeline. Each one runs its loop in Express, calls the AI service only for the next step, and works through read-only tools that take tenancy from the server.

```mermaid
flowchart LR
    classDef ai fill:#EAF1FA,stroke:#2F5E9E,color:#171612;
    classDef server fill:#171612,stroke:#171612,color:#FAF9F5;
    classDef human fill:#FDF1E2,stroke:#9A4500,color:#171612;

    subgraph Pipeline["Complaint pipeline (deterministic first)"]
        direction LR
        Submit["Anonymous report"] --> Spam["Spam screen<br/>rules + BERT"]
        Spam --> Dedupe["Duplicates<br/>Redis claim + e5 similarity"]
        Dedupe --> Extract["Extraction<br/>gpt-4o-mini, rule fallback"]
        Extract --> Classify["Classification<br/>rules + zero-shot, severity only goes up"]
        Classify --> Route["Routing<br/>VERIFIED NGOs, in waves"]
    end

    subgraph Agents["Agents (off by default, loop in Express)"]
        direction TB
        Loop["Agent loop<br/>step, tool, token and time budgets"]
        Step["AI service /internal/agent/step<br/>stateless step proxy"]
        Tools["Read-only tools<br/>tenant context from the server"]
        Guards["Guards<br/>grounding, tenancy, severity, verified NGOs"]
        Loop --> Step
        Loop --> Tools
        Step --> Guards
    end

    Route -. NO_ELIGIBLE escalation .-> Triage["Escalation triage"]
    Triage --> Loop
    Clarify["Citizen clarification"] --> Loop
    Assist["NGO ops assistant"] --> Loop
    Sitrep["Daily situation report"] --> Loop

    Guards --> Proposal["Triage proposal"]:::human
    Proposal --> Approve{"Super admin approval"}:::human
    Approve -->|approved| Action["Existing action paths only"]
    Approve -->|rejected| Stop["No change"]
    Guards --> Questions["Up to 3 questions saved<br/>status unchanged"]
    Guards --> Answer["Cited answer to one NGO"]
    Guards --> Report["Stored report for super admins"]

    class Spam,Dedupe,Extract,Classify,Step ai;
    class Loop,Tools,Guards server;
```

Extraction falls back to rules when the LLM is unavailable, and duplicate claims fall back to the database when Redis is down. An agent that fails, is refused by a guard or runs out of budget leaves the deterministic flow unchanged. Only triage can change routing, and only after a human approves it.

---

## Complaint lifecycle

Every complaint is one document moving through a strict state machine (`Complaint.status`). Nothing is inferred from side tables, so anyone can read one record and know exactly where a case stands.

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

Mechanics that matter in a dispatch system:

- **Waves, not broadcasts.** Each offer carries a `dispatchWave` and a `matchScore`. Wave 1 goes only to the best-matched NGOs. The next wave opens only if nobody accepts in time.
- **Atomic claims.** Accepting an offer is one conditional update. Two simultaneous accepts produce one winner and one clear conflict, and the other NGOs' offers are cancelled.
- **One active escalation per reason.** A partial unique index on `(complaintId, reason, isActive)` lets sweeps run repeatedly without duplicating escalations.
- **Append-only classification audit.** The live value records whether it came from a rule, the model or a human. The model's prediction and confidence are kept even when a rule wins.

---

## Safety, privacy and security

| Area | What the platform does |
| :--- | :--- |
| **Emergency protection** | A model can never block or downgrade an emergency-sounding report on its own. Borderline cases go to human review. |
| **Anonymous tracking** | Only the SHA-256 hash of the tracking token is stored. The token is sent in a header, never in a URL. |
| **Location** | Coordinates are opt-in with explicit consent, rounded to about a metre, dropped when the fix is too imprecise, shown only to the accepting NGO and assigned volunteers, and never returned by public tracking. |
| **Authentication** | 15-minute access tokens, rotated and hashed refresh sessions, single-use password reset links that revoke every session, and no account enumeration. |
| **Authorization** | Every non-public route checks role and NGO membership. NGO-scoped queries filter by the caller's NGO in the query itself. The event stream applies the same scoping. |
| **Input** | Every request body, query and parameter is validated with zod: bounded strings and arrays, whitelisted enums, ObjectId checks and no operator injection. |
| **Abuse limits** | Rate limits on public submission, tracking, login and recovery; daily SMS cap. |
| **Secrets and logs** | Production refuses to start without distinct JWT secrets. Structured logs redact tokens, passwords and secrets. 5xx responses never leak internals. |
| **Supply chain** | `npm audit`, `pip-audit`, dependency review and a gitleaks secret scan in CI; Dependabot updates. |

---

## Tech stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, React Router 7, TanStack Query 5, Tailwind CSS 4, Vite, lucide-react, self-hosted Fraunces and IBM Plex fonts |
| **Backend API** | Node.js 20+ (ESM), Express 5, Mongoose 9, zod 4, jsonwebtoken, bcryptjs, helmet, express-rate-limit, pino, Swagger UI |
| **Background jobs** | BullMQ 5 on Redis |
| **AI service** | Python 3.11+, FastAPI, PyTorch, Hugging Face Transformers, sentence-transformers, OpenAI SDK |
| **Data** | MongoDB (Atlas in production), Redis (Upstash in production) |
| **Testing** | Vitest, Supertest and mongodb-memory-server (backend); pytest (AI service); Vitest and Testing Library (frontend); Playwright (end to end) |
| **Tooling** | ESLint, oxlint, ruff, GitHub Actions, Docker and Docker Compose |

CI runs Node 22 and Python 3.12.

---

## Design system

The interface is designed to feel **calm, credible and fast**, like a well-run operations desk rather than an alarm panel.

- **Three-colour discipline.** An ivory canvas, warm ink and one terracotta accent. Severity colours always appear with a text label and an icon, never colour alone.
- **Accessible by default.** Every colour pair meets WCAG AA (`node Frontend/scripts/checkContrast.mjs` verifies 25 pairs). Focus is always visible, dialogs trap focus and close on Escape, every input is labelled, and motion respects `prefers-reduced-motion`.
- **Type with a job.** Fraunces for headings, IBM Plex Sans with IBM Plex Sans Devanagari so Hindi reports render in the same design, and IBM Plex Mono for case IDs, tokens and countdowns.
- **Ledger, not cards.** Operational screens are tables with a severity rail that collapse into stacked lists on phones. Navigation is a sidebar on desktop, an icon rail on tablets and a drawer on phones, plus a bottom tab bar for volunteers.
- **Every state designed.** Loading skeletons match the final layout, empty states are specific, errors offer a retry, and toasts are announced to screen readers.

All tokens live in one place: the `@theme` block of `Frontend/src/styles/index.css`.

---

## Repository structure

```
ReliefSync-AI/
├── Frontend/                     React SPA
│   ├── src/
│   │   ├── app/                  App, route tree, role guards
│   │   ├── layouts/              Public layout and the responsive app shell
│   │   ├── pages/                public/ · ngo/ · volunteer/ · admin/
│   │   ├── components/ui/        Design-system primitives (DataTable, Sheet, Field, ...)
│   │   ├── components/domain/    Severity badges, timelines, operations panel, ...
│   │   ├── hooks/api/            TanStack Query hooks, one file per resource
│   │   ├── services/api.js       The only HTTP client (refresh single-flight)
│   │   └── styles/index.css      Design tokens
│   ├── tests/                    Vitest + Testing Library
│   └── e2e/                      Playwright smoke tests
├── Backend/                      Express API and workers
│   ├── src/
│   │   ├── routes/ controllers/  HTTP layer
│   │   ├── validators/           zod request schemas
│   │   ├── services/             Business rules (routing, matching, events, recovery, ...)
│   │   ├── agents/               Agent runner, read-only tools, guards
│   │   ├── repositories/         All database access
│   │   ├── models/               Mongoose schemas
│   │   ├── queues/ workers/      BullMQ producers and worker processes
│   │   └── config/               Environment-driven settings with safe defaults
│   ├── evals/agents/             Synthetic agent scenarios, metrics and the gated runner
│   ├── openapi/                  OpenAPI 3.1 specification (served at /api/docs)
│   ├── scripts/                  Seeders, backups, load test, diagnostics
│   └── tests/                    Unit and integration tests
├── AI-Service/                   FastAPI ML microservice, offline evals and tests
├── docs/                         Runbook, case study, deployment proposal, screenshots
├── .github/                      CI workflows and Dependabot
└── docker-compose.yml            Full local stack
```

---

## Getting started

### Prerequisites

- **Node.js 20+** and **Python 3.11+**
- **MongoDB** and **Redis**, either local or in Docker
- Optional: an **OpenAI API key** for LLM extraction (rule-based extraction is used without one) and **SMTP** credentials for real email

### Option A: Docker Compose

Runs MongoDB, Redis, the AI service, the API and both workers.

```bash
cp .env.compose.example .env        # set JWT_SECRET, JWT_REFRESH_SECRET (different) and AI_SERVICE_API_KEY
docker compose up --build           # API on http://localhost:5000
docker compose --profile seed run --rm seed-admin   # create the super admin from SUPER_ADMIN_* in .env
docker compose --profile seed run --rm seed-demo    # optional demo NGO, NGO admin and volunteer
cd Frontend && npm install && npm run dev            # SPA on http://localhost:5173
```

- Data persists in the `mongo-data`, `redis-data` and `model-cache` volumes. `docker compose down -v` removes them.
- The first AI request downloads the models (several hundred MB), so the first report can be slow.
- The stack runs with `NODE_ENV=production`, so the API refuses to start with missing or identical JWT secrets.

> **Status:** the backend image layout has been reproduced and run outside Docker, but a full `docker compose up --build` has not yet been run in this repository's development environment.

### Option B: run each service yourself

```bash
# 1. Install
cd Backend && npm install
cd ../AI-Service && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd ../Frontend && npm install

# 2. Configure: copy each .env.example to .env and fill it in (see Configuration)

# 3. Seed (needs MongoDB)
cd Backend && node scripts/createDemoData.js && node scripts/createSuperAdmin.js

# 4. Run, each in its own terminal
redis-server
cd AI-Service && uvicorn main:app --reload --port 8000
cd Backend && npm run dev                  # API on :5000
cd Backend && npm run worker               # background worker
cd Backend && npm run escalation-worker    # escalation worker
cd Frontend && npm run dev                 # SPA on :5173
```

On Windows, activate the virtual environment with `.venv\Scripts\Activate.ps1`.

### Demo accounts

`createDemoData.js` creates a verified NGO with an NGO admin and a volunteer account. `createSuperAdmin.js` creates the super admin from `SUPER_ADMIN_*`. To show one-click demo logins on the login page during local development, set `VITE_SHOW_DEMO_LOGINS=true` in `Frontend/.env`. They are hidden by default and never include the super admin.

---

## Configuration

Every variable is documented, with a safe placeholder, in the matching `.env.example`: [`Backend/.env.example`](Backend/.env.example), [`AI-Service/.env.example`](AI-Service/.env.example) and [`.env.compose.example`](.env.compose.example). The API validates its configuration at startup and reports every problem at once, instead of failing on first use.

| Variable | Service | Purpose |
| :--- | :--- | :--- |
| `MONGO_URL` | Backend | MongoDB connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Backend | Token signing. Must differ in production |
| `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` | Backend, AI | Internal AI calls. The key must match on both sides |
| `FRONTEND_URL` | Backend | CORS allow-list and the base for emailed links (comma-separated) |
| `BACKEND_REDIS_URL`, `BULLMQ_REDIS_URL` | Backend | Cache, dedupe claims, queues and event relay |
| `OPENAI_API_KEY` | AI | Optional LLM extraction |
| `EMAIL_USER`, `EMAIL_PASS` | Backend | SMTP for notifications and recovery links |
| `NOTIFICATION_SMS_ENABLED`, `NOTIFICATION_SMS_DAILY_CAP` | Backend | Optional SMS channel (off by default) and its cost cap |
| `LOCATION_*` | Backend | Distance weights, radii and the precision threshold for location matching |
| `DASHBOARD_*` | Backend | Overdue threshold and sample limits for operations metrics |
| `PUBLIC_SUBMIT_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Backend | Abuse limits (raise only for load tests) |
| `API_DOCS_ENABLED` | Backend | Serve `/api/docs` in production |
| `AGENTS_ENABLED`, `AGENT_TRIAGE_ENABLED`, `AGENT_CLARIFICATION_ENABLED`, `AGENT_ASSISTANT_ENABLED`, `AGENT_SITREP_ENABLED` | Backend | Agent master switch and one switch per agent. All off by default |
| `AGENT_ASSISTANT_RATE_PER_MINUTE`, `AGENT_MAX_STEPS`, `AGENT_MAX_TOOL_CALLS`, `AGENT_TIMEOUT_MS`, `AGENT_MAX_TOKENS_PER_RUN` | Backend | Per-user assistant limit and per-run budgets |
| `SITREP_CRON` | Backend | When the daily situation report is generated (UTC, default `15 0 * * *`) |
| `VITE_API_URL` | Frontend | API base URL when it is not `http://localhost:5000/api` |

---

## Testing and quality

```bash
cd Backend    && npm run lint && npm test        # ESLint + Vitest (in-memory MongoDB, fake Redis and AI)
cd AI-Service && ruff check . && pytest          # ML libraries stubbed; no model downloads
cd Frontend   && npm run lint && npm test && npm run build
cd Frontend   && npm run e2e                     # Playwright in system Chrome, against a running stack
```

| Suite | Size | Highlights |
| :--- | :--- | :--- |
| Backend | 740 tests in 95 files | Scripted agent trajectories (tool order, tenancy refusals, budget stops), refresh rotation and replay, NGO isolation, concurrent offer acceptance, duplicate submissions, redispatch idempotency, emergency-language protection, Redis and AI outages, event-stream scoping, account recovery, location ranking, SMS consent and caps |
| AI service | 178 tests | Service-key auth, request bounds, cache fail-open, extraction fallback, readiness |
| Frontend | 101 tests | API client refresh single-flight, route guards, accessible fields, dialogs and tables, report draft recovery, live-event reconnects |
| Agent evals | 95 synthetic scenarios | Data shape and metric tests run in CI. Live runs call the AI service and need `--live` |
| End to end | 5 flows × desktop and phone | Report then track, wrong token, NGO login, access control, keyboard and mobile navigation |

GitHub Actions run lint, tests and build for each project on every pull request and push to `main`, plus dependency review, `npm audit`, `pip-audit` and a gitleaks secret scan. An OpenAPI alignment test fails the build if a mounted route is missing from the specification.

### Model evaluation

Model quality is measured offline on synthetic datasets. Each run writes a dated report to `AI-Service/evals/reports/`, and a CI gate fails if the committed baseline regresses.

- **Rules baseline, 150-row complaints set:** CRITICAL recall 0.611 and 33 severity downgrades, up from 0.278 and 46 before the Phase 1 safety fixes. Category accuracy is 0.467, which is still low.
- **Not yet measured:** the LLM and zero-shot systems, because their evals call OpenAI.
- **Agents:** offline tests and scenario data only. No live agent numbers have been published.

The full figures, the method and what is still weak are in the [AI case study](docs/ai-case-study.md).

---

## Operations

- **Health probes:** `GET /api/health/live` (process up), `GET /api/health/ready` (MongoDB connected), and the AI service's `GET /ready` (no model failed to load). Redis and AI outages deliberately do not take the API out of rotation, because both fail open.
- **Graceful shutdown:** the API and workers drain in-flight requests and jobs on `SIGTERM`, with a bounded timeout.
- **Logs:** structured JSON (pino) with a request ID that follows each request into the AI service and background jobs. Secrets are redacted.
- **Backups:** `Backend/scripts/backupMongo.sh` and `restoreMongo.sh`. Restoring needs `--confirm`.
- **Load test:** `Backend/scripts/loadTest.js` measures submission, tracking and readiness throughput.

The [runbook](docs/runbook.md) covers tracing a complaint end to end, probes, backups and load-test baselines.

---

## Deployment

The reference deployment uses five managed pieces: the **frontend** on Vercel, the **API and two workers** on Render, the **AI service** on Render (starter plan or larger, for model memory), **MongoDB Atlas** and **Upstash Redis**.

<details>
<summary><b>Step-by-step</b></summary>

1. **Data stores.** Create a MongoDB Atlas cluster (your `MONGO_URL`) and an Upstash Redis database (your `BACKEND_REDIS_URL` and `BULLMQ_REDIS_URL`).
2. **Render services.** From this repository, create:
   - a Web Service for the API (root `Backend/`, `npm install`, `npm start`), with health check path `/api/health/ready`;
   - two Background Workers (`npm run worker` and `npm run escalation-worker`);
   - a Web Service for the AI service (root `AI-Service/`, `pip install -r requirements.txt`, `uvicorn main:app --host 0.0.0.0 --port $PORT`), with health check path `/ready`.

   Set the environment variables from the `.env.example` files, using the same `AI_SERVICE_API_KEY` on the API and the AI service.
3. **Vercel.** Import the repository with root directory `Frontend`, and set `VITE_API_URL` to your API URL followed by `/api`.
4. **Close the loop.** Set the API's `FRONTEND_URL` to the Vercel URL and redeploy. Then run the seed scripts once against the production database.

</details>

A staged continuous-deployment design, with automatic staging and manually approved production, is proposed in [docs/continuous-deployment.md](docs/continuous-deployment.md).

---

## API overview

The interactive reference is served at **`/api/docs`** (raw specification at `/api/docs/openapi.json`). It is on by default outside production. Set `API_DOCS_ENABLED=true` to enable it in production. All routes live under `/api`, and responses use the envelope `{ success, message?, data?, code?, errors? }`.

| Group | Example endpoints | Access |
| :--- | :--- | :--- |
| `public/complaints` | `POST /public/complaints`, `GET /public/complaints/:id`, `POST /public/complaints/:id/clarify` | Public, rate-limited. Tracking needs the private token |
| `public/ngos` | `GET /public/ngos` | Public |
| `auth` | `POST /auth/login`, `POST /auth/register-ngo`, `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email` | Public, rate-limited |
| `ngo` | `GET /ngo/case-offers`, `PATCH /ngo/case-offers/:id/respond`, `PATCH /ngo/me`, `POST /ngo/assistant/messages`, `GET /ngo/assistant/conversations/:id` | NGO admin and coordinator. The assistant is limited per user and scoped to the NGO |
| `volunteers` | `GET /volunteers`, `PATCH /volunteers/me/availability`, `PATCH /volunteers/me/notification-preferences` | NGO staff and volunteers |
| `volunteer-offers`, `volunteer-assignments` | `PATCH /volunteer-offers/:id/respond`, `PATCH /volunteer-assignments/:id/progress` | Volunteers |
| `needs`, `matching`, `assignments`, `reports` | `GET /matching/needs/:id/recommendations`, `PUT /assignments/:id/status`, `POST /reports/text` | NGO staff |
| `dashboard` | `GET /dashboard/overview`, `GET /dashboard/operations` | NGO staff, own NGO only |
| `super-admin` | `GET /super-admin/ngos`, `GET /super-admin/spam-queue`, `GET /super-admin/escalations`, `GET /super-admin/operations`, `GET /super-admin/system-health`, `GET /super-admin/sitreps`, `POST /super-admin/sitreps` | Super admin |
| `events` | `GET /events/stream` | Any signed-in user, scoped to their own NGO, volunteer record or the platform |
| `health` | `GET /health/live`, `GET /health/ready` | Public |

---

## Roadmap

- [ ] Choose an SMS vendor and connect it behind the existing provider interface (a mock runs today)
- [ ] Wire the Playwright suite and a Docker Compose stack into CI
- [ ] Staged continuous deployment with approval gates ([proposal](docs/continuous-deployment.md))
- [ ] WhatsApp as a further notification channel
- [ ] Offline-capable public reporting (PWA) for low-connectivity areas
- [ ] Dedicated vector search (for example pgvector or Qdrant) for duplicate detection at higher volume
- [ ] Optional mandatory email verification for new NGO administrators

---

## Contributing

Read [`CLAUDE.md`](CLAUDE.md) before contributing. It is the single source for conventions:

- Layering: route → controller → service → repository → model. Controllers never touch models directly.
- Validate every input, keep tenant isolation in the query, and use atomic conditional updates for state changes.
- Keep the AI service to scores and extractions only, and never weaken the safety rules above.
- Small commits in [Conventional Commits](https://www.conventionalcommits.org/) format, for example `fix(routing): skip unverified NGOs in redispatch wave`.
- Run lint, tests and build for every project you touch, and update the OpenAPI specification for any API change.

No license file has been added to this repository yet.

<div align="center">
<br/>
<sub>ReliefSync AI: safety-constrained triage, explainable decisions and event-driven coordination for community and disaster relief.</sub>
</div>
