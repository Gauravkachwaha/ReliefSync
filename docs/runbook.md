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
