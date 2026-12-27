import { beforeEach, describe, expect, it } from "vitest";

import { createToolRegistry } from "../../src/agents/toolRegistry.js";
import { SITREP_TOOLS } from "../../src/agents/tools/sitrep/sitrepTools.js";
import AiCallLog from "../../src/models/AiCallLog.js";
import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import { createComplaint } from "../support/factories.js";

const registry = createToolRegistry(SITREP_TOOLS);
const HOUR = 60 * 60 * 1000;
let now;
let ctx;

// The window is the last 24 hours. Tools take it from the context, never from arguments.
function freshContext() {
  now = Date.now();
  ctx = {
    role: "super_admin",
    actor: "system:sitrep",
    windowStart: new Date(now - 24 * HOUR),
    windowEnd: new Date(now + HOUR),
    now,
  };
}

async function run(name, args = {}, context = ctx) {
  const outcome = await registry.execute({ name, rawArguments: JSON.stringify(args), ctx: context });
  return outcome.ok ? JSON.parse(outcome.content) : outcome;
}

// Backdates a row without the timestamps plugin, which would otherwise set updatedAt to now.
async function backdate(complaint, { createdAt, updatedAt }) {
  await Complaint.collection.updateOne({ _id: complaint._id }, { $set: { createdAt, updatedAt } });
}

beforeEach(async () => {
  freshContext();
  await Complaint.deleteMany({});
  await Escalation.deleteMany({});
  await AiCallLog.deleteMany({});
});

describe("situation report tools", () => {
  it("count complaints received in the window, by status", async () => {
    await createComplaint({ status: "NGOS_NOTIFIED" });
    await createComplaint({ status: "NGOS_NOTIFIED" });
    await createComplaint({ status: "RESOLVED" });
    const old = await createComplaint({ status: "RESOLVED" });
    await backdate(old, { createdAt: new Date(now - 3 * 24 * HOUR), updatedAt: new Date(now - 3 * 24 * HOUR) });

    const result = await run("get_status_counts");

    expect(result.metrics["complaints.received"]).toBe(3);
    expect(result.metrics["complaints.status.ngos_notified"]).toBe(2);
    expect(result.metrics["complaints.status.resolved"]).toBe(1);
  });

  it("counts only cases waiting for more than twelve hours as stuck", async () => {
    const stuck = await createComplaint({ status: "NEEDS_CLARIFICATION" });
    await backdate(stuck, { createdAt: new Date(now - 13 * HOUR), updatedAt: new Date(now - 13 * HOUR) });
    await createComplaint({ status: "NEEDS_CLARIFICATION" });
    const finished = await createComplaint({ status: "RESOLVED" });
    await backdate(finished, { createdAt: new Date(now - 20 * HOUR), updatedAt: new Date(now - 20 * HOUR) });

    const result = await run("get_stuck_cases");

    expect(result.metrics["stuck.total"]).toBe(1);
    expect(result.metrics["stuck.status.needs_clarification"]).toBe(1);
  });

  it("lists only recurring category and location pairs, and never a single report", async () => {
    for (let index = 0; index < 3; index += 1) {
      await createComplaint({ category: "FOOD_RELIEF", locationHint: "Hazratganj" });
    }
    await createComplaint({ category: "MEDICAL_SUPPORT", locationHint: "Alambagh" });

    const result = await run("get_hotspots");

    expect(result.metrics["hotspots.count"]).toBe(1);
    expect(result.metrics["hotspot.1.category"]).toBe("FOOD_RELIEF");
    expect(result.metrics["hotspot.1.location"]).toBe("Hazratganj");
    expect(result.metrics["hotspot.1.count"]).toBe(3);
    expect(JSON.stringify(result)).not.toContain("Alambagh");
  });

  it("counts open escalations by priority and escalations opened in the window", async () => {
    // One active escalation per complaint and reason, so each escalation needs its own complaint.
    const [first, second, third] = [
      await createComplaint({ severity: "HIGH" }),
      await createComplaint({ severity: "HIGH" }),
      await createComplaint({ severity: "HIGH" }),
    ];
    await Escalation.create({ complaintId: first._id, reason: "NO_ELIGIBLE_NGO", priority: "HIGH", message: "No NGO" });
    await Escalation.create({ complaintId: second._id, reason: "NO_ELIGIBLE_NGO", priority: "URGENT", message: "No NGO" });
    await Escalation.create({ complaintId: third._id, reason: "NO_ELIGIBLE_NGO", priority: "HIGH", message: "No NGO", status: "RESOLVED" });

    const result = await run("get_escalation_summary");

    expect(result.metrics["escalations.open"]).toBe(2);
    expect(result.metrics["escalations.open.high"]).toBe(1);
    expect(result.metrics["escalations.open.urgent"]).toBe(1);
    expect(result.metrics["escalations.opened"]).toBe(3);
  });

  it("reports AI calls and the fallback rate in the window", async () => {
    await AiCallLog.create({ operation: "extract", fallbackReason: null });
    await AiCallLog.create({ operation: "extract", fallbackReason: "TIMEOUT" });
    await AiCallLog.create({ operation: "classify", fallbackReason: null });
    await AiCallLog.create({ operation: "classify", fallbackReason: null });

    const result = await run("get_ai_health");

    expect(result.metrics["ai.calls"]).toBe(4);
    expect(result.metrics["ai.fallbacks"]).toBe(1);
    expect(result.metrics["ai.fallback_rate"]).toBe(0.25);
    expect(result.metrics["model_health.available"]).toBe(false);
  });

  it("refuses window or clock arguments from the model", async () => {
    const result = await registry.execute({
      name: "get_status_counts",
      rawArguments: JSON.stringify({ windowStart: "2000-01-01T00:00:00.000Z" }),
      ctx,
    });

    expect(result).toEqual({ ok: false, code: "INVALID_ARGUMENTS" });
  });

  it("are refused to any role other than super admin", async () => {
    const result = await registry.execute({
      name: "get_status_counts",
      rawArguments: "{}",
      ctx: { ...ctx, role: "ngo" },
    });

    expect(result).toEqual({ ok: false, code: "FORBIDDEN_TOOL" });
  });
});
