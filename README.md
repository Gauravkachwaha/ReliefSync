<div align="center">

# 🤝 ReliefSync AI

**AI-assisted disaster & community relief coordination — from a public complaint to a dispatched volunteer, with safety-conscious automation the whole way.**

[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=for-the-badge)](#)
[![Node](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](#)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](#)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203-005571?style=for-the-badge&logo=fastapi&logoColor=white)](#)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](#)
[![Redis](https://img.shields.io/badge/Redis-Cache%20%2B%20Queues-DC382D?style=for-the-badge&logo=redis&logoColor=white)](#)

[Overview](#-overview) • [Features](#-what-it-does) • [Architecture](#-architecture) • [Lifecycle](#-complaint-lifecycle) • [Tech Stack](#%EF%B8%8F-tech-stack) • [Design](#-design-language) • [Getting Started](#-getting-started) • [Deployment](#%EF%B8%8F-deployment) • [API Surface](#-api-surface) • [Roadmap](#-roadmap)

</div>

---

> **⚡ Quick start**
> ```bash
> git clone <this-repo> && cd ReliefSync-AI
> # fill in the three .env files (see Getting Started ↓)
> cd Backend && npm install && node scripts/createDemoData.js && node scripts/createSuperAdmin.js
> cd ../AI-Service && python -m venv .venv && pip install -r requirements.txt
> cd ../Frontend && npm install
> # then run Redis, AI-Service, Backend, and Frontend each in their own terminal
> ```
> Full walkthrough (env vars, seeding, run commands) is in [Getting Started](#-getting-started).

---

## 📖 Overview

During a crisis, reports arrive messy, duplicated, and at volume. **ReliefSync AI** is a backend-first coordination platform that takes raw public complaints — submitted with no login required — and automatically:

1. Screens them for spam, with **emergency language always protected from auto-blocking**
2. Detects duplicates by *meaning*, not just exact text, using multilingual sentence embeddings
3. Extracts structured fields (category, severity, skills needed) with an LLM-backed extractor that falls back to deterministic rule-based extraction if the LLM call fails
4. Classifies category and severity with a hybrid of deterministic rules and a zero-shot ML model
5. Routes the case to **verified NGOs** in waves, with automatic expiry and redispatch if nobody responds
6. Matches and offers the case to suitable **volunteers** once an NGO accepts
7. Notifies everyone involved and **escalates to a human coordinator** when automation hits a dead end

Every AI decision is conservative by design: models suggest, rules and humans stay in control of anything high-stakes. Every step is logged, so the full lifecycle of a complaint is auditable end to end.

<p align="center">
  <img src="assets/screenshot-landing.png" alt="Public landing page" width="90%" />
  <br/><sub>The public landing page — report an emergency or track an existing one, no account required.</sub>
</p>

---

## ✨ What It Does

<table>
<tr>
<td width="50%" valign="top">

### 🛡️ Safety-First AI Triage
- Rule-based spam screening **plus** a pretrained BERT spam classifier
- Hybrid decision policy — a model alone can never silently block an emergency-sounding report
- Semantic duplicate detection via `intfloat/multilingual-e5-small` embeddings, catching reworded duplicates exact-match would miss
- Category & severity classification blending deterministic rules with a multilingual zero-shot classifier; severity can be raised automatically but never silently lowered
- LLM-backed field extraction (OpenAI, `gpt-4o-mini`) for messy English/Hindi complaint text, with an automatic deterministic-rules fallback if the LLM call fails or is disabled

</td>
<td width="50%" valign="top">

### 🚑 Verified Routing & Matching
- Only **verified** NGOs are eligible for automatic routing
- Offers dispatch in ranked waves (category fit, service area, capacity, SLA, reliability) — not a blast to everyone at once
- Once an NGO accepts, volunteers are ranked and offered the same way
- Atomic claim logic — two NGOs (or two volunteers) can never grab the same case

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ⏱️ Background Reliability
- BullMQ + Redis workers handle offer expiry, redispatch waves, notification delivery, and escalation sweeps off the request path
- Redis also caches AI model outputs and workflow calls — and **fails open**, so a Redis outage degrades gracefully instead of breaking submissions
- Redis also arbitrates exact-duplicate complaints atomically (`SET NX EX`) — two identical submissions arriving at the same instant can't both slip past the fingerprint check, with an automatic fallback to the old database check if Redis is unavailable
- Idempotent notification outbox — the same event can never fire two duplicate alerts

</td>
<td width="50%" valign="top">

### 🧭 Full Coordination Loop
- Secure, tokenized complaint tracking for anonymous citizens (raw token never touches the database — only its hash)
- Automatic escalation to a human coordinator when automation can't resolve a case on its own — no eligible NGO, an offer nobody accepted before its SLA, a stalled assignment — each with a specific, filterable reason code
- Short-lived JWT access tokens plus rotated, hashed refresh sessions (HttpOnly cookie) — a stolen access token is worthless within minutes, and replaying a used refresh token is rejected
- NGO dashboard: case offers, AI volunteer matching, roster management, task allocations, situation reports, routing settings
- Volunteer portal: availability switch, offers, live per-task progress logging
- Super Admin console: NGO verification, spam review queue, escalations, and a full AI agent + notification audit trail

</td>
</tr>
</table>

<p align="center">
  <img src="assets/screenshot-ngo-dashboard.png" alt="NGO dashboard" width="49%" />
  <img src="assets/screenshot-admin-spam.png" alt="Super admin spam review queue" width="49%" />
  <br/><sub>Left: an NGO's case-offer dashboard. Right: the Super Admin spam review queue.</sub>
</p>
<p align="center">
  <img src="assets/screenshot-volunteer-offers.png" alt="Volunteer portal home" width="70%" />
  <br/><sub>The volunteer portal — availability, live offers, and per-task progress.</sub>
</p>

---

## 🏗️ Architecture

ReliefSync AI is split into two backend services on purpose: **Express owns every business decision and database write**; the **FastAPI service only returns model scores** over an internal, authenticated API. This keeps AI inference swappable and testable in isolation from routing/dispatch logic.

```mermaid
graph TD
    classDef client fill:#7c3aed,stroke:#6d28d9,stroke-width:2px,color:#fff;
    classDef server fill:#646cff,stroke:#4d53cc,stroke-width:2px,color:#fff;
    classDef db fill:#47a248,stroke:#3b853c,stroke-width:2px,color:#fff;
    classDef ai fill:#ee4c2c,stroke:#c43f24,stroke-width:2px,color:#fff;
    classDef worker fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#111;

    Public["Public Portal<br/>(Report · Track · NGO Directory)"]:::client
    NgoApp["NGO Admin App<br/>(Offers · Matching · Roster)"]:::client
    VolApp["Volunteer App<br/>(Offers · Tasks)"]:::client
    AdminApp["Super Admin Console<br/>(Verification · Escalations · Audit)"]:::client

    API["Express API Gateway<br/>(auth, routing, business rules)"]:::server
    Mongo[("MongoDB<br/>complaints, offers, assignments, logs")]:::db
    Redis[("Redis<br/>cache + dedupe claims + BullMQ queues")]:::db
    AI["FastAPI AI Microservice<br/>(spam · embeddings · classification · LLM extraction)"]:::ai
    Worker["Background Workers<br/>expiry · redispatch · notifications · escalation"]:::worker

    Public -->|Submit / Track| API
    NgoApp -->|Accept offers, match volunteers| API
    VolApp -->|Accept offers, log progress| API
    AdminApp -->|Verify, resolve, audit| API

    API -->|Persist state| Mongo
    API -->|Internal service key| AI
    API -->|Cache reads/writes| Redis
    API -->|Enqueue jobs| Redis
    Redis -->|Jobs claimed| Worker
    Worker -->|Status updates| Mongo
```

---

## 🔄 Complaint Lifecycle

Every complaint is a single document that moves through a strict state machine (`Complaint.status`) — nothing is inferred from side tables, so any admin can look at one record and know exactly where a case stands and why.

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED
    SUBMITTED --> BLOCKED: spam-screened out
    SUBMITTED --> REVIEW_REQUIRED: borderline spam / policy conflict
    SUBMITTED --> DUPLICATE: matches an existing case
    SUBMITTED --> PROCESSING: passed spam + duplicate checks
    PROCESSING --> NEEDS_CLARIFICATION: extractor couldn't fill required fields
    PROCESSING --> READY_FOR_ROUTING: category + severity resolved
    READY_FOR_ROUTING --> NGOS_NOTIFIED: wave 1 offers sent to ranked NGOs
    NGOS_NOTIFIED --> NGOS_NOTIFIED: wave expires, unaccepted → redispatch to next wave
    NGOS_NOTIFIED --> NGO_ACCEPTED: an NGO claims the case
    NGO_ACCEPTED --> VOLUNTEER_MATCHING: ranked volunteer offers sent
    VOLUNTEER_MATCHING --> PARTIALLY_ASSIGNED: some seats filled
    VOLUNTEER_MATCHING --> FULLY_ASSIGNED: all seats filled
    PARTIALLY_ASSIGNED --> FULLY_ASSIGNED
    FULLY_ASSIGNED --> IN_PROGRESS
    IN_PROGRESS --> RESOLVED
    NGOS_NOTIFIED --> [*]: no eligible NGO → Escalation(NO_ELIGIBLE_NGO)
    VOLUNTEER_MATCHING --> [*]: no eligible volunteer → Escalation(NO_ELIGIBLE_VOLUNTEER)
    SUBMITTED --> REJECTED_AS_SPAM
    PROCESSING --> CANCELLED
```

A few mechanics worth calling out, since they're the parts that are easy to get wrong in a dispatch system like this:

- **Offer waves, not a broadcast.** Each `NgoCaseOffer` / `VolunteerOffer` carries a `dispatchWave` number and a `matchScore`. Wave 1 goes only to the top-ranked eligible candidates; if none accept before the SLA, `ngoRedispatchService` / `volunteerMatchingService` opens the next wave against the *next* tier — so a low-capacity NGO ten waves away doesn't get paged before a well-matched one two blocks away has had a chance to respond.
- **One active escalation per reason.** `Escalation` has a partial unique index on `(complaintId, reason, isActive: true)` — so the redispatch sweep can run repeatedly without ever creating duplicate escalations for the same stuck case.
- **The classification audit trail is append-only.** `finalCategorySource` / `finalSeveritySource` record whether the *live* category/severity came from `RULE`, `ML`, or a human `MANUAL` override, while the raw `mlPredictedCategory`, `mlCategoryConfidence`, and `classificationPolicyStatus` fields are kept alongside — even when the rule-based value wins — so a reviewer can always see what the model *would have* said.
- **Guest tracking never stores the raw token.** `guestTrackingTokenHash` is the only thing persisted; the token itself is handed to the citizen once at submission time and never written to the database in plaintext.

---

## 🛠️ Tech Stack

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | React 19, React Router, TanStack Query, Tailwind CSS v4, Vite | Role-based dashboards (public, NGO, volunteer, super admin) with real URL routing, live data caching, and a warm editorial design system |
| **Backend API** | Node.js, Express 5, JWT, Mongoose | Auth, business rules, atomic routing/matching logic, all database writes |
| **AI Microservice** | FastAPI, PyTorch, Hugging Face Transformers, OpenAI API | Spam classification, multilingual duplicate embeddings, zero-shot category/severity classification, LLM-backed field extraction with rule-based fallback |
| **Data** | MongoDB, Redis | MongoDB for durable state; Redis for model-output caching, atomic exact-duplicate claims, and BullMQ job queues |
| **Background Jobs** | BullMQ | Offer expiry sweeps, redispatch waves, notification delivery, escalation sweeps |
| **Notifications** | Nodemailer (SMTP), console/in-app outbox | Idempotent notification log with pluggable channels |

---

## 🎨 Design Language

The UI follows a **warm, editorial design system** — calm and human rather than "emergency-app neon":

- **Three-color discipline**: ivory canvas (`#FAF9F5`), warm ink, and one terracotta accent. Text and buttons use the AA-compliant `accent-600` (`#B5492F`); the brighter `#D97757` is for non-text marks only. Semantic colours (critical, high, medium, success) appear only for severity, status and destructive actions, always with a text label and icon. `node Frontend/scripts/checkContrast.mjs` verifies the pairs.
- **Typography**: [Fraunces](https://fonts.google.com/specimen/Fraunces) for headings, [IBM Plex Sans](https://www.ibm.com/plex/) (with IBM Plex Sans Devanagari, so Hindi reports render in the same design) for UI and body copy, and IBM Plex Mono for case IDs, tokens and countdowns. All fonts are self-hosted.
- **Layout**: operational screens are tables and hairline lists with a severity rail, not stacks of cards; one accent action per screen. Navigation is a sidebar on desktop, an icon rail on tablets and a drawer on phones (plus a bottom tab bar for volunteers). Motion is limited to state changes and respects `prefers-reduced-motion`.
- All tokens live in one place — `Frontend/src/styles/index.css` (`@theme` block) — so the entire palette and type scale can be retuned from a single file.

---

## 📂 Repository Structure

```
ReliefSync-AI/
├── Frontend/                    # React 19 + Vite + Tailwind SPA
│   └── src/
│       ├── app/                 # App shell, router, route guards
│       ├── layouts/             # Public layout + 3 role-based app shells
│       ├── pages/                # public/ · ngo/ · volunteer/ · admin/
│       ├── components/ui/       # Design-system primitives (Button, Card, Modal, Toast…)
│       ├── hooks/api/           # TanStack Query hooks, one file per backend resource
│       ├── context/             # Auth + Toast providers
│       └── services/api.js      # Thin fetch client (env-configurable base URL)
├── Backend/                     # Express REST API
│   ├── scripts/                 # DB seeders (createDemoData, createSuperAdmin) & diagnostics
│   └── src/
│       ├── controllers/ routes/ # HTTP layer
│       ├── services/            # Business logic (routing, matching, spam policy, escalation…)
│       ├── repositories/        # Mongoose data access
│       ├── models/              # Complaint, NGO, Volunteer, Assignment, Escalation…
│       ├── queues/ workers/     # BullMQ background processing
│       └── config/              # DB, Redis/BullMQ, offer expiry & redispatch tuning
├── AI-Service/                  # FastAPI ML microservice
│   ├── routes/                  # spam_model · embedding_model · complaint_classifier · cache
│   └── services/                # Model loading, inference, OpenAI extraction/classification, Redis-backed result caching
└── assets/                      # README media
```

---

## 🚀 Getting Started

### Prerequisites
`Node.js 20+` · `Python 3.11+` · `MongoDB` · `Redis`

### 1. Environment Variables

<details>
<summary><b>Backend (<code>Backend/.env</code>)</b></summary>

```env
MONGO_URL=mongodb://localhost:27017/reliefsync
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

JWT_SECRET=your_jwt_secret_key
# Required in production and must differ from JWT_SECRET (the server refuses to start otherwise)
JWT_REFRESH_SECRET=your_separate_refresh_token_secret

AI_SERVICE_URL=http://127.0.0.1:8000
AI_SERVICE_API_KEY=your_internal_fastapi_secret
AI_SERVICE_TIMEOUT_MS=10000

EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASS=your_gmail_app_password

SUPER_ADMIN_NAME=ReliefSync Super Admin
SUPER_ADMIN_EMAIL=superadmin@example.com
SUPER_ADMIN_PASSWORD=change_this_before_deployment
```
</details>

<details>
<summary><b>AI Microservice (<code>AI-Service/.env</code>)</b></summary>

```env
AI_SERVICE_API_KEY=your_internal_fastapi_secret
SPAM_MODEL_ENABLED=true
EMBEDDING_MODEL_ENABLED=true
COMPLAINT_CLASSIFIER_ENABLED=true

# OpenAI-backed extraction + classification (optional — falls back to rule-based extraction if unset/unavailable)
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL_NAME=gpt-4o-mini
OPENAI_EXTRACTION_ENABLED=true
OPENAI_CLASSIFIER_ENABLED=true
```
</details>

<details>
<summary><b>Frontend (<code>Frontend/.env</code>, optional)</b></summary>

```env
# Only needed when the backend isn't on localhost:5000
VITE_API_URL=https://your-backend.example.com/api
```
</details>

### 2. Install & Seed

```bash
# Backend
cd Backend && npm install
node scripts/createDemoData.js     # seeds a verified NGO + demo NGO admin + volunteer
node scripts/createSuperAdmin.js   # seeds the super admin account

# AI microservice
cd ../AI-Service
python -m venv .venv && .venv\Scripts\Activate.ps1   # Windows
# source .venv/bin/activate                            # macOS/Linux
pip install -r requirements.txt

# Frontend
cd ../Frontend && npm install
```

### 3. Run Everything

```bash
# Terminal 1 — Redis (already running as a service, or via Docker)
redis-server

# Terminal 2 — AI microservice
cd AI-Service && uvicorn main:app --reload --port 8000

# Terminal 3 — Backend API
cd Backend && npm run dev

# Terminal 4 — Frontend
cd Frontend && npm run dev
```

Open **http://localhost:5173**. To show one-click demo logins for the NGO admin and volunteer seed accounts, set `VITE_SHOW_DEMO_LOGINS=true` in `Frontend/.env` (they are hidden by default and never include the super admin). Create the super admin with `node scripts/createSuperAdmin.js`.

---

## ✅ Testing & CI

```bash
cd Backend && npm run lint && npm test            # eslint + vitest (in-memory MongoDB, fake Redis/AI)
cd AI-Service && ruff check . && pytest           # ML libraries are stubbed; no model downloads
cd Frontend && npm run lint && npm test && npm run build   # oxlint + vitest (jsdom) + production build
cd Frontend && npm run e2e                        # Playwright smoke tests in system Chrome (needs the API with the demo seed and `npm run dev`)
```

GitHub Actions (`.github/workflows/`) runs these per project on every push to `main` and every pull request touching that project (`backend.yml`, `ai-service.yml`, `frontend.yml`). `security.yml` adds dependency review (PRs), `npm audit` / `pip-audit` for production dependencies, and a gitleaks secret scan; it also runs weekly. Dependabot (`.github/dependabot.yml`) opens grouped update PRs.

**Branch protection (one-time, in GitHub → Settings → Branches → `main`):** require a pull request, require the status checks `Backend / test`, `AI-Service / test`, `Frontend / build`, `Security / npm-audit`, `Security / gitleaks`, require branches to be up to date, and block force pushes. These settings live in GitHub and cannot be committed to the repository.

---

## 🐳 Docker

```bash
cp .env.compose.example .env            # then fill in the three secrets (openssl rand -hex 32)
docker compose up --build               # mongo, redis, ai-service, backend (:5000), worker, escalation-worker
docker compose --profile seed run --rm seed-admin   # create the super admin from SUPER_ADMIN_* in .env
docker compose --profile seed run --rm seed-demo    # optional demo NGO/volunteer data (local use only)
cd Frontend && npm run dev              # the SPA runs outside compose on :5173
```

- Data lives in the `mongo-data` and `redis-data` volumes, and downloaded model weights in `model-cache`. `docker compose down -v` deletes them.
- The first AI request downloads the models (several hundred MB); the AI service reports healthy before that, so the first complaint can be slow.
- The AI service is not published to the host. Check it through the API: `curl localhost:5000/api/health/ai-service`.
- The stack runs with `NODE_ENV=production`: the server refuses to start unless `JWT_SECRET` and `JWT_REFRESH_SECRET` are set and different. Compose reports a missing variable by name.
- **Status:** these files were written without Docker available and have not been built or run. Report any build error as a bug.

---

## ☁️ Deployment

The stack is split into 5 deployable pieces: **Frontend** (Vercel), **Backend API + 2 background workers** (Render), **AI microservice** (Render), **MongoDB** (Atlas), **Redis** (Upstash).

<details>
<summary><b>Step-by-step</b></summary>

**1. Data stores (free tier)**
- [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) → create a free M0 cluster → get the connection string (this is your `MONGO_URL`)
- [Upstash](https://upstash.com/) → create a free Redis database → get the `rediss://…` connection string (this is your `BACKEND_REDIS_URL` / `REDIS_URL`)

**2. Backend + workers + AI service, on Render**
- Push this repo to GitHub
- In Render: create 4 services from the repo — a Web Service for `reliefsync-backend` (root `Backend/`, `npm install`, `npm start`), two Background Workers for `reliefsync-worker` (`npm run worker`) and `reliefsync-escalation-worker` (`npm run escalation-worker`), and a Web Service for `reliefsync-ai-service` (root `AI-Service/`, `pip install -r requirements.txt`, `uvicorn main:app --host 0.0.0.0 --port $PORT`)
- Note: the AI service needs at least the `starter` plan, not free — it loads PyTorch/Transformer models that don't fit in 512MB
- Fill in each service's env vars from the `.env` templates above: your Atlas `MONGO_URL`, Upstash `BACKEND_REDIS_URL`/`REDIS_URL`, a shared `AI_SERVICE_API_KEY` (make one up, use the same value on both `reliefsync-backend` and `reliefsync-ai-service`), `AI_SERVICE_URL` (the AI service's own `https://reliefsync-ai-service.onrender.com` URL), and SMTP/OpenAI creds if you want real emails and LLM-backed extraction
- Leave `FRONTEND_URL` blank for now — you'll fill it in after step 3 (until then only localhost origins pass CORS)
- Set the backend's **Health Check Path** to `/api/health/ready` and the AI service's to `/ready` (see the [runbook](docs/runbook.md#6-health-probes-configure-these-on-the-platform) for probes, backups and load testing)

**3. Frontend, on Vercel**
- [Vercel](https://vercel.com/new) → Import the same repo
- Set **Root Directory** to `Frontend`
- Framework preset: Vite (auto-detected); build command `npm run build`; output `dist`
- Add an env var `VITE_API_URL` = `https://reliefsync-backend.onrender.com/api` (your actual Render backend URL + `/api`)
- Deploy — you'll get a `https://your-app.vercel.app` URL

**4. Close the loop**
- Back in Render, set `reliefsync-backend`'s `FRONTEND_URL` to your Vercel URL (this is what CORS checks against) and redeploy that one service
- Seed demo data by running `node scripts/createDemoData.js` and `node scripts/createSuperAdmin.js` from a Render Shell on the backend service (or locally, pointed at the Atlas connection string)

</details>

---

## 🔌 API Surface

The full, interactive reference (request bounds, roles, error codes and examples) is served by the backend at **`/api/docs`** (raw spec at `/api/docs/openapi.json`). It is on by default outside production; set `API_DOCS_ENABLED=true` to expose it in production. The spec lives in `Backend/openapi/*.yaml` and a test fails if it drifts from the mounted routes, so update it whenever you add or change an endpoint. The table below is a summary.

All routes are mounted under `/api`. Public routes need no auth; everything else requires a JWT bearer token, and `/super-admin/*` additionally requires the `super_admin` role.

| Group | Examples | Notes |
| :--- | :--- | :--- |
| `auth` | `POST /auth/login`, `POST /auth/register-ngo`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email` | NGO self-registration creates the NGO + its first admin in one call. Password reset links are single use, expire in 30 min and sign the account out everywhere; the forgot endpoint never reveals whether an email is registered |
| `public/complaints` | `POST /public/complaints`, `GET /public/complaints/:id` | Rate-limited, no login; tracking requires the private token |
| `ngo` | `GET /ngo/case-offers`, `PATCH /ngo/case-offers/:id/respond` | NGO accept/reject drives atomic case claiming |
| `volunteers` / `volunteer-offers` / `volunteer-assignments` | `PATCH /volunteers/me/availability`, `PATCH /volunteer-offers/:id/respond` | Volunteer self-service + NGO roster management |
| `matching` / `assignments` | `GET /matching/needs/:id/recommendations` | Skill + location + workload + reliability scored ranking |
| `super-admin` | `GET /super-admin/spam-queue`, `PATCH /super-admin/escalations/:id/resolve`, `GET /super-admin/system-health`, `GET /super-admin/operations` | Coordinator-only oversight endpoints, queue health and platform-wide operations metrics |
| `dashboard` | `GET /dashboard/overview`, `GET /dashboard/operations` | NGO-scoped headline counts and response-time, unresolved, overdue and failed-notification metrics (`period`, `severity` filters) |
| `events` | `GET /events/stream` | Authenticated server-sent events scoped to the caller's NGO, volunteer record or the platform; the SPA refetches on each event |
| `notifications` | `POST /notifications/sms-status` | SMS delivery receipts, authenticated by a shared secret header; off until configured |

Optional location: reports may include opt-in coordinates, NGOs a service centre and radius, volunteers a base location. Distance then adds to the ranking; without coordinates the ranking is unchanged. Coordinates never appear on public tracking.

---

## 🗺️ Roadmap

- [ ] **Automated test suite** — spam/emergency-protection cases, race conditions on NGO acceptance, redispatch idempotency, concurrent-submission fingerprint claiming, Redis fail-open behavior
- [ ] **GIS-based matching** — real geospatial distance instead of text-based location matching
- [ ] **Offline-capable public intake** — PWA support for drafting reports without connectivity
- [ ] **Vector search engine migration** — move duplicate/similarity search to a dedicated vector store (Qdrant/pgvector) as volume grows
- [ ] **Additional notification channels** — SMS/WhatsApp providers behind the existing outbox abstraction

---

<div align="center">

Built as a full-stack, AI-assisted systems project — safety-constrained triage, explainable hybrid decisions, and event-driven coordination over a from-scratch relief workflow.

</div>
