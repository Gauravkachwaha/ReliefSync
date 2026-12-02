import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import NGO from "../../src/models/NGO.js";
import User from "../../src/models/User.js";

const validBody = (overrides = {}) => ({
  ngo: { name: "Helping Hands", email: "ngo@example.org", phone: "123", ...overrides.ngo },
  admin: { name: "Asha", email: "asha@example.org", password: "longenough1", ...overrides.admin },
});

describe("POST /api/auth/register-ngo input handling", () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it("ignores server-controlled fields sent by the client", async () => {
    const res = await request(app)
      .post("/api/auth/register-ngo")
      .send(
        validBody({
          ngo: { verificationStatus: "VERIFIED", impactScore: 999, impactBadges: ["x"] },
          admin: { role: "super_admin", isActive: false, ngoId: "000000000000000000000000" },
        }),
      );

    expect(res.status).toBe(201);
    const user = await User.findOne({ email: "asha@example.org" });
    const ngo = await NGO.findOne({ email: "ngo@example.org" });

    // Self-registered NGOs must wait for super-admin verification.
    expect(ngo.verificationStatus).toBe("PENDING");
    expect(user.role).toBe("admin");
    expect(user.isActive).toBe(true);
    expect(String(user.ngoId)).toBe(String(ngo._id));
    expect(ngo.impactScore).toBe(0);
    expect(ngo.impactBadges).toEqual([]);
  });

  it("rejects operator objects, short passwords and missing fields with 400", async () => {
    const cases = [
      validBody({ ngo: { name: { $ne: null } } }),
      validBody({ admin: { password: "short" } }),
      validBody({ admin: { email: ["a@b.co"] } }),
      { ngo: validBody().ngo },
      validBody({ ngo: { name: "x".repeat(151) } }),
    ];

    for (const body of cases) {
      const res = await request(app).post("/api/auth/register-ngo").send(body);
      expect(res.status).toBe(400);
    }

    expect(await NGO.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe("POST /api/auth/register-ngo conflicts", () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it("returns 409 for a duplicate NGO email, case-insensitively", async () => {
    await request(app).post("/api/auth/register-ngo").send(validBody()).expect(201);

    const res = await request(app)
      .post("/api/auth/register-ngo")
      .send(validBody({ ngo: { email: "NGO@Example.org" }, admin: { email: "other@example.org" } }));

    expect(res.status).toBe(409);
    expect(await NGO.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(1);
  });

  it("returns 409 and leaves no orphan NGO when the admin email is taken", async () => {
    await request(app).post("/api/auth/register-ngo").send(validBody()).expect(201);

    const res = await request(app)
      .post("/api/auth/register-ngo")
      .send(validBody({ ngo: { email: "second@example.org" } }));

    expect(res.status).toBe(409);
    expect(await NGO.countDocuments({ email: "second@example.org" })).toBe(0);
  });

  it("cleans up when two identical registrations race", async () => {
    const results = await Promise.all([
      request(app).post("/api/auth/register-ngo").send(validBody()),
      request(app).post("/api/auth/register-ngo").send(validBody()),
    ]);

    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await NGO.countDocuments()).toBe(1);
    expect(await User.countDocuments()).toBe(1);
  });
});

describe("auth payload validation", () => {
  it("rejects operator objects and missing fields on login with field errors", async () => {
    const app = createApp();

    const injected = await request(app)
      .post("/api/auth/login")
      .send({ email: { $gt: "" }, password: { $gt: "" } });
    expect(injected.status).toBe(400);
    expect(injected.body.code).toBe("VALIDATION_ERROR");
    expect(injected.body.errors.map((e) => e.path).sort()).toEqual(["email", "password"]);

    const missing = await request(app).post("/api/auth/login").send({});
    expect(missing.status).toBe(400);
    expect(missing.body.message).toBe("Email is required");
  });

  it("reports registration field errors by path", async () => {
    const res = await request(createApp())
      .post("/api/auth/register-ngo")
      .send({ ngo: { name: "N", email: "bad" }, admin: { name: "A", email: "a@b.co", password: "short" } });

    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.path).sort()).toEqual(["admin.password", "ngo.email"]);
    expect(JSON.stringify(res.body)).not.toContain("short");
  });
});
