import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { reportWindowFor } from "../../src/agents/sitrepAgent.js";
import SituationReport from "../../src/models/SituationReport.js";
import situationReportRepository from "../../src/repositories/situationReportRepository.js";
import { authHeader, createNgoMember, createUser } from "../support/factories.js";

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_SITREP_ENABLED"];
let savedEnv;
let app;
let superAdmin;

const DAY = 24 * 60 * 60 * 1000;

async function storeReport(dayOffset) {
  const base = Date.UTC(2026, 11, 28);
  const windowStart = new Date(base - dayOffset * DAY);

  return await situationReportRepository.createIfAbsent({
    windowStart,
    windowEnd: new Date(windowStart.getTime() + DAY),
    status: "READY",
    metrics: { "complaints.received": 4 },
    narrative: { headline: `Report ${dayOffset}`, sections: [], focus: [] },
    generatedAt: new Date(),
  });
}

beforeEach(async () => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.AGENTS_ENABLED = "true";
  process.env.AGENT_SITREP_ENABLED = "true";
  app = createApp();
  superAdmin = await createUser({ role: "super_admin" });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe("GET /api/super-admin/sitreps", () => {
  it("lists reports newest first with pagination", async () => {
    await storeReport(2);
    await storeReport(1);
    await storeReport(3);

    const res = await request(app).get("/api/super-admin/sitreps?page=1&limit=2").set(authHeader(superAdmin));

    expect(res.status).toBe(200);
    expect(res.body.data.map((report) => report.narrative.headline)).toEqual(["Report 1", "Report 2"]);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 2, total: 3, hasMore: true });
  });

  it("returns 400 for a bad page size", async () => {
    const res = await request(app).get("/api/super-admin/sitreps?limit=0").set(authHeader(superAdmin));

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("returns 401 without a token and 403 to an NGO admin", async () => {
    const { user: ngoAdmin } = await createNgoMember("admin");

    expect((await request(app).get("/api/super-admin/sitreps")).status).toBe(401);
    expect((await request(app).get("/api/super-admin/sitreps").set(authHeader(ngoAdmin))).status).toBe(403);
  });
});

describe("GET /api/super-admin/sitreps/:id", () => {
  it("returns one report with its metrics and narrative", async () => {
    const { report } = await storeReport(1);

    const res = await request(app).get(`/api/super-admin/sitreps/${report._id}`).set(authHeader(superAdmin));

    expect(res.status).toBe(200);
    expect(res.body.data.metrics).toEqual({ "complaints.received": 4 });
    expect(res.body.data.narrative.headline).toBe("Report 1");
  });

  it("returns 404 for an unknown report and 400 for a malformed id", async () => {
    const missing = await request(app)
      .get("/api/super-admin/sitreps/65a000000000000000000001")
      .set(authHeader(superAdmin));
    const malformed = await request(app).get("/api/super-admin/sitreps/not-an-id").set(authHeader(superAdmin));

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
  });
});

describe("POST /api/super-admin/sitreps", () => {
  it("returns 503 when the report agent is disabled", async () => {
    process.env.AGENT_SITREP_ENABLED = "false";

    const res = await request(app).post("/api/super-admin/sitreps").set(authHeader(superAdmin));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
  });

  it("returns the stored report when one already exists for the window", async () => {
    const { windowStart } = reportWindowFor(Date.now());
    const stored = await situationReportRepository.createIfAbsent({
      windowStart,
      windowEnd: new Date(windowStart.getTime() + DAY),
      status: "READY",
      metrics: {},
      narrative: { headline: "Already written", sections: [], focus: [] },
      generatedAt: new Date(),
    });

    const res = await request(app).post("/api/super-admin/sitreps").set(authHeader(superAdmin));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("EXISTS");
    expect(res.body.data.narrative.headline).toBe("Already written");
    expect(await SituationReport.countDocuments({})).toBe(1);
    expect(stored.created).toBe(true);
  });

  it("returns 503 when the job cannot be queued, and stores nothing", async () => {
    // BullMQ is disabled in tests, so queueing fails.
    const res = await request(app).post("/api/super-admin/sitreps").set(authHeader(superAdmin));

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    expect(await SituationReport.countDocuments({})).toBe(0);
  });

  it("returns 403 to an NGO admin", async () => {
    const { user: ngoAdmin } = await createNgoMember("admin");

    const res = await request(app).post("/api/super-admin/sitreps").set(authHeader(ngoAdmin));

    expect(res.status).toBe(403);
  });
});
