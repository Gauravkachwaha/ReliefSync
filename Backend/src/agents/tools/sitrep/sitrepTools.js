import { z } from "zod";

import aiCallLogRepository from "../../../repositories/aiCallLogRepository.js";
import complaintRepository from "../../../repositories/complaintRepository.js";
import escalationRepository from "../../../repositories/escalationRepository.js";
import modelHealthSnapshotRepository from "../../../repositories/modelHealthSnapshotRepository.js";

// The report's window and clock come from the server context, never from model arguments. Every tool
// returns { metrics: { key: value } }. The narrative may refer to these keys, but cannot invent numbers.
const SUPER_ADMIN = "super_admin";
const STUCK_STATUSES = ["NEEDS_CLARIFICATION", "REVIEW_REQUIRED", "NGOS_NOTIFIED", "VOLUNTEER_MATCHING"];
const STUCK_AFTER_MS = 12 * 60 * 60 * 1000;
const HOTSPOT_MIN_COUNT = 3;
const HOTSPOT_LIMIT = 5;
const HOTSPOT_LOCATION_CHARS = 60;

const windowOf = (ctx) => ({ from: ctx.windowStart, to: ctx.windowEnd });
const sum = (rows) => rows.reduce((total, row) => total + row.count, 0);
const statusKey = (status) => status.toLowerCase();

const getStatusCounts = {
  name: "get_status_counts",
  description: "Count complaints received in the report window, by status.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const rows = await complaintRepository.countByStatusBetween(windowOf(ctx));
    const metrics = { "complaints.received": sum(rows) };
    for (const row of rows) {
      metrics[`complaints.status.${statusKey(row._id)}`] = row.count;
    }
    return { metrics };
  },
};

const getStuckCases = {
  name: "get_stuck_cases",
  description: "Count cases waiting in a non-final status that have not changed for twelve hours.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const rows = await complaintRepository.countStuckByStatus({
      statuses: STUCK_STATUSES,
      updatedBefore: new Date(ctx.now - STUCK_AFTER_MS),
    });
    const metrics = { "stuck.total": sum(rows) };
    for (const row of rows) {
      metrics[`stuck.status.${statusKey(row._id)}`] = row.count;
    }
    return { metrics };
  },
};

const getHotspots = {
  name: "get_hotspots",
  description: "List the category and location pairs that recur in the report window.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const rows = await complaintRepository.topHotspotsBetween({
      ...windowOf(ctx),
      minCount: HOTSPOT_MIN_COUNT,
      limit: HOTSPOT_LIMIT,
    });
    const metrics = { "hotspots.count": rows.length };
    rows.forEach((row, index) => {
      const rank = index + 1;
      metrics[`hotspot.${rank}.category`] = row._id.category;
      metrics[`hotspot.${rank}.location`] = String(row._id.locationHint).slice(0, HOTSPOT_LOCATION_CHARS);
      metrics[`hotspot.${rank}.count`] = row.count;
    });
    return { metrics };
  },
};

const getEscalationSummary = {
  name: "get_escalation_summary",
  description: "Count open escalations by priority, and escalations opened in the report window.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const [open, opened] = await Promise.all([
      escalationRepository.countOpenByPriority(),
      escalationRepository.countOpenedBetween(windowOf(ctx)),
    ]);
    const metrics = { "escalations.open": sum(open), "escalations.opened": opened };
    for (const row of open) {
      metrics[`escalations.open.${statusKey(row._id)}`] = row.count;
    }
    return { metrics };
  },
};

const getAiHealth = {
  name: "get_ai_health",
  description: "Count AI calls and fallbacks in the report window, and the latest model health figures.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const [{ calls, fallbacks }, snapshot] = await Promise.all([
      aiCallLogRepository.countCallsAndFallbacks(windowOf(ctx)),
      modelHealthSnapshotRepository.findLatestBefore(ctx.windowEnd),
    ]);

    return {
      metrics: {
        "ai.calls": calls,
        "ai.fallbacks": fallbacks,
        "ai.fallback_rate": calls > 0 ? Number((fallbacks / calls).toFixed(3)) : null,
        "model_health.available": Boolean(snapshot),
        "model_health.psi_category": snapshot?.psiCategory ?? null,
        "model_health.psi_severity": snapshot?.psiSeverity ?? null,
        "model_health.correction_rate": snapshot?.correctionRate ?? null,
      },
    };
  },
};

export const SITREP_TOOLS = [getStatusCounts, getStuckCases, getHotspots, getEscalationSummary, getAiHealth];
