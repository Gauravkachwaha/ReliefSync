import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import ModelHealthSnapshot from "../../src/models/ModelHealthSnapshot.js";
import { authHeader, createNgo, createUser } from "../support/factories.js";

const snapshotFor = (day) => ({
  windowKey: `2026-12-${String(day).padStart(2, "0")}`,
  windowStart: new Date(Date.UTC(2026, 11, day)),
  windowEnd: new Date(Date.UTC(2026, 11, day + 1)),
  sampleCount: 40,
  fallbackRate: 0.1,
  psiCategory: 0.05,
});

describe("super admin model health", () => {
  let app;
  let superAdmin;

  beforeEach(async () => {
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
    await ModelHealthSnapshot.deleteMany({});
    await ModelHealthSnapshot.create([snapshotFor(25), snapshotFor(26), snapshotFor(27)]);
  });

  const get = (url, user = superAdmin) => {
    const req = request(app).get(url);
    return user ? req.set(authHeader(user)) : req;
  };

  it("returns the newest windows first, with the thresholds they were judged against", async () => {
    const res = await get("/api/super-admin/model-health");

    expect(res.status).toBe(200);
    expect(res.body.data.snapshots.map((s) => s.windowKey)).toEqual(["2026-12-27", "2026-12-26", "2026-12-25"]);
    expect(res.body.data.thresholds).toMatchObject({ fallbackRate: 0.3, psi: 0.25 });
    expect(res.body.data.minSamples).toBe(30);
  });

  it("honours a limit and caps it", async () => {
    const one = await get("/api/super-admin/model-health?limit=1");

    expect(one.body.data.snapshots).toHaveLength(1);
    expect(one.body.data.snapshots[0].windowKey).toBe("2026-12-27");
    expect((await get("/api/super-admin/model-health?limit=0")).status).toBe(400);
    expect((await get("/api/super-admin/model-health?limit=61")).status).toBe(400);
    expect((await get("/api/super-admin/model-health?limit=lots")).status).toBe(400);
  });

  it("returns 401 without a token", async () => {
    expect((await get("/api/super-admin/model-health", null)).status).toBe(401);
  });

  it("returns 403 to an NGO admin", async () => {
    const ngoAdmin = await createUser({ role: "admin", ngo: await createNgo() });

    expect((await get("/api/super-admin/model-health", ngoAdmin)).status).toBe(403);
  });
});
