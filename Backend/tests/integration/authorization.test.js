import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";

import { createApp } from "../../src/app.js";
import { authHeader, createNgoMember, createUser } from "../support/factories.js";

const id = new mongoose.Types.ObjectId().toString();

// [method, path, roles that may pass the guard]
const NGO_STAFF = ["admin", "coordinator"];
const protectedRoutes = [
  ["get", "/api/ngo/me", NGO_STAFF],
  ["patch", "/api/ngo/me", ["admin"]],
  ["get", "/api/ngo/case-offers", NGO_STAFF],
  ["patch", `/api/ngo/case-offers/${id}/respond`, ["admin"]],
  ["get", "/api/assignments", NGO_STAFF],
  ["post", "/api/assignments", NGO_STAFF],
  ["put", `/api/assignments/${id}/status`, NGO_STAFF],
  ["get", "/api/dashboard/overview", NGO_STAFF],
  ["get", "/api/dashboard/critical-needs", NGO_STAFF],
  ["get", `/api/matching/needs/${id}/recommendations`, NGO_STAFF],
  ["get", "/api/needs", NGO_STAFF],
  ["get", `/api/needs/${id}`, NGO_STAFF],
  ["get", "/api/reports", NGO_STAFF],
  ["post", "/api/reports/text", NGO_STAFF],
  ["post", "/api/summaries/generate", NGO_STAFF],
  ["post", "/api/volunteers", ["admin"]],
  ["put", `/api/volunteers/${id}`, ["admin"]],
  ["post", `/api/volunteers/${id}/account`, ["admin"]],
  ["get", "/api/volunteers/me", ["volunteer"]],
  ["patch", "/api/volunteers/me/availability", ["volunteer"]],
  ["get", "/api/volunteer-offers/ngo", NGO_STAFF],
  ["get", "/api/volunteer-offers/me", ["volunteer"]],
  ["patch", `/api/volunteer-offers/${id}/respond`, ["volunteer"]],
  ["get", "/api/volunteer-assignments/me", ["volunteer"]],
  ["patch", `/api/volunteer-assignments/${id}/progress`, ["volunteer"]],
  ["get", "/api/super-admin/ngos", ["super_admin"]],
  ["patch", `/api/super-admin/ngos/${id}/verification`, ["super_admin"]],
  ["get", "/api/super-admin/spam-queue", ["super_admin"]],
  ["get", "/api/super-admin/escalations", ["super_admin"]],
  ["get", "/api/super-admin/audit-logs", ["super_admin"]],
  ["get", "/api/super-admin/analytics", ["super_admin"]],
];

const ALL_ROLES = ["admin", "coordinator", "volunteer", "super_admin"];

describe("route authorization", () => {
  let app;
  const users = {};

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(async () => {
    const { ngo, user: admin } = await createNgoMember("admin");
    users.admin = admin;
    users.coordinator = await createUser({ role: "coordinator", ngo });
    users.volunteer = await createUser({ role: "volunteer", ngo });
    users.super_admin = await createUser({ role: "super_admin" });
  });

  it.each(protectedRoutes)("%s %s requires a bearer token", async (method, path) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe("UNAUTHENTICATED");
  });

  it.each(protectedRoutes)("%s %s rejects a forged token", async (method, path) => {
    const res = await request(app)[method](path).set("Authorization", "Bearer not.a.jwt");

    expect(res.status).toBe(401);
  });

  it.each(protectedRoutes)("%s %s rejects roles outside %j", async (method, path, allowed) => {
    for (const role of ALL_ROLES.filter((candidate) => !allowed.includes(candidate))) {
      const res = await request(app)[method](path).set(authHeader(users[role]));

      expect(res.status, `${role} should be forbidden`).toBe(403);
    }
  });

  it.each(protectedRoutes)("%s %s lets %j past the guard", async (method, path, allowed) => {
    for (const role of allowed) {
      const res = await request(app)[method](path).set(authHeader(users[role])).send({});

      expect([401, 403], `${role} was blocked by the guard`).not.toContain(res.status);
    }
  });

  it("rejects tokens for deactivated users", async () => {
    users.admin.isActive = false;
    await users.admin.save();

    const res = await request(app).get("/api/ngo/me").set(authHeader(users.admin));
    expect(res.status).toBe(401);
  });
});
