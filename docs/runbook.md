# Runbook: tracing a complaint end to end

Every complaint has two identifiers: the public **`complaintId`** (for example `RS-1A2B3C4D5E6F`) and its Mongo **`_id`**. Logs carry a **`requestId`** for each API request and a **`jobId`** for each background job.

## 1. Find the complaint
```js
// mongosh
const c = db.complaints.findOne({ complaintId: "RS-1A2B3C4D5E6F" });
c._id; c.status; c.finalSpamDecision; c.category; c.severity; c.classificationPolicyStatus;
```
`status` is the source of truth for where the case is in the state machine (see the README diagram). Do not infer state from side collections.

## 2. Follow it through the collections (all keyed by `complaintId` = the complaint's `_id`)
| Question | Collection | Look at |
| :--- | :--- | :--- |
| What did the AI/rules decide and why? | `agentruns` | `agentType`, `status`, `decisionSummary`, `toolCalls`. Spam, duplicate, extraction and classification each log a run |
| Which NGOs were offered the case, and what happened? | `ngocaseoffers` | `status` (PENDING/ACCEPTED/REJECTED/EXPIRED/CANCELLED), `dispatchWave`, `expiresAt` |
| Which volunteers were offered it? | `volunteeroffers` | `status`, `matchScore`, `matchReasons`, `expiresAt` |
| Who is working on it? | `assignments` | `status`, `progressUpdates` |
| Was a human asked to step in? | `escalations` | `reason` (`NO_ELIGIBLE_NGO` / `NO_ELIGIBLE_VOLUNTEER`), `status`, `isActive` |
| Were notifications sent? | `notificationlogs` | `status` (QUEUED/PROCESSING/SENT/FAILED), `channel`, `idempotencyKey`, `bullMqJobId` |

## 3. Find the logs
Logs are JSON lines (pino). Useful filters (with `jq`):
```bash
# everything for one API request (the id is returned in the X-Request-Id response header)
... | jq 'select(.req.id == "<requestId>" or .requestId == "<requestId>")'
# the same request inside the AI service
... | jq 'select(.service == "reliefsync-ai-service" and .requestId == "<requestId>")'
# one background job
... | jq 'select(.jobId == "<jobId>")'
# failures only
... | jq 'select(.level >= 50)'
```
A citizen or NGO can quote the `X-Request-Id` from their browser's network tab (the API exposes it through CORS). The same id reaches the AI service, so a slow or failed extraction can be matched to the originating request.

Secrets are redacted (`Authorization`, cookies, tracking tokens, passwords, emails and phones). Never ask a user to paste a tracking token into a ticket.

## 4. Common situations
| Symptom | Check | Likely cause / action |
| :--- | :--- | :--- |
| Complaint stuck in `READY_FOR_ROUTING` | `ngocaseoffers` empty? `agentruns` | No verified NGO supports the category/area. An escalation (`NO_ELIGIBLE_NGO`) should exist; resolve it from the Super Admin escalations page |
| `NGOS_NOTIFIED` for a long time | offers' `expiresAt`; system-health `stalled[]` | The background worker is not running, so offers are not expiring or being re-dispatched. Start `npm run worker` |
| Notification `QUEUED` for a long time | system-health `stuckNotifications` | Redis was down at enqueue time. The requeue sweep retries it; check the worker |
| AI extraction slow or failing | system-health `ai` (p95, timeouts); `agentruns` | The AI service is cold-loading models or down. The rule-based fallback is used; see the AI-Service logs by `requestId` |
| Spam decision conflict (409) | `status` | Another admin already decided, or the complaint is no longer awaiting review |

## 5. System health page / endpoint
`GET /api/super-admin/system-health` summarises queue counts and delay, failed jobs, stuck notifications, AI latency and the 5xx rate, with a plain-language `stalled[]` list. AI and request metrics are in memory (per API instance, reset on restart).

---

## 6. Health probes (configure these on the platform)

| Service | Liveness (restart if failing) | Readiness (remove from rotation) |
| :--- | :--- | :--- |
| API | `GET /api/health/live` | `GET /api/health/ready` — 503 until MongoDB is connected |
| AI service | `GET /health` | `GET /ready` — 503 only if an enabled model **failed to load** |

Readiness deliberately ignores Redis and the AI service: both fail open, so their outage degrades features but must not take the API out of rotation. Models in the AI service load lazily, so `loaded: false` right after boot is normal and still ready.

On Render, set the API's **Health Check Path** to `/api/health/ready` and the AI service's to `/ready`.

**Shutdown.** The API and both workers handle `SIGTERM`: they stop taking work, let the in-flight request or job finish, close queues and MongoDB, then exit 0. `SHUTDOWN_TIMEOUT_MS` caps the wait (API 10 s, workers 30 s by default) before a forced exit 1.

## 7. Backups and restore

Requires the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/) (`mongodump`, `mongorestore`).

```bash
# backup: timestamped gzip archive in ./backups, archives older than 14 days pruned
MONGO_URL=... bash Backend/scripts/backupMongo.sh
BACKUP_RETENTION_DAYS=30 MONGO_URL=... bash Backend/scripts/backupMongo.sh /var/backups/reliefsync

# restore (needs --confirm; --drop replaces each collection for a clean restore)
MONGO_URL=... bash Backend/scripts/restoreMongo.sh backups/reliefsync-<timestamp>.archive.gz --confirm --drop
```

- Atlas free (M0) clusters have no automated backups, so schedule the backup script (cron or a Render cron job) and copy archives off the machine.
- Always rehearse a restore into a **scratch** database before relying on it. The scripts are tested against stand-in tools only; a real dump and restore has not been run in this repository's CI or on the dev machine.
- Backups contain personal data (complaint text, contact details). Store them encrypted and never commit them (`backups/` is git-ignored).

## 8. Load testing

```bash
# API started with the public limits raised, against a THROWAWAY database:
#   PUBLIC_SUBMIT_RATE_LIMIT_MAX=100000 PUBLIC_TRACKING_RATE_LIMIT_MAX=100000 npm start
BASE_URL=http://localhost:5000 CONCURRENCY=20 REQUESTS=500 node Backend/scripts/loadTest.js
```

It measures the readiness probe, complaint submission and guest tracking, prints rps and p50/p95/p99, and exits 1 if any scenario drops below 99% success.

**Baseline (one run, dev laptop, in-memory MongoDB, AI service unreachable so the rule-based fallback ran, 200 requests per scenario at concurrency 20):**

| Scenario | rps | p50 | p95 | p99 | Success |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `/api/health/ready` | 1200 | 9 ms | 35 ms | 42 ms | 100% |
| Submit complaint | 189 | 85 ms | 253 ms | 333 ms | 100% |
| Track complaint | 1212 | 15 ms | 21 ms | 24 ms | 100% |

This is a regression baseline, not a capacity figure: a real Atlas cluster, a live AI service and network latency will be slower. Re-run it on staging before launch. NGO offer acceptance is not load-tested; its concurrency is covered by `tests/integration/concurrency.*.test.js`.
