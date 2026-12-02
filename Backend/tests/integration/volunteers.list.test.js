import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { authHeader, createNgoMember, createVolunteer } from "../support/factories.js";

describe("GET /api/volunteers (paginated roster)", () => {
  let app;
  let ngo;
  let admin;

  beforeEach(async () => {
    app = createApp();
    ({ ngo, user: admin } = await createNgoMember("admin"));
  });

  const list = (query = "") => request(app).get(`/api/volunteers${query}`).set(authHeader(admin));

  it("returns data, count and pagination metadata", async () => {
    for (let i = 0; i < 5; i += 1) await createVolunteer({ ngo });

    const res = await list("?limit=2&page=2");

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3, hasMore: true });
  });

  it("works without any query (backward compatible) and rejects bad bounds", async () => {
    await createVolunteer({ ngo });

    expect((await list()).body.data).toHaveLength(1);
    expect((await list("?limit=1000")).status).toBe(400);
    expect((await list("?page=0")).status).toBe(400);
  });

  it("filters by availability, status, skill and search text", async () => {
    await createVolunteer({ ngo, name: "Asha Rao", availability: "busy", skills: ["driving"] });
    await createVolunteer({ ngo, name: "Ravi Kumar", availability: "available", skills: ["first aid"], location: "Delhi" });
    await createVolunteer({ ngo, name: "Meera", availability: "available", verificationStatus: "SUSPENDED" });

    expect((await list("?availability=busy")).body.data.map((v) => v.name)).toEqual(["Asha Rao"]);
    expect((await list("?verificationStatus=suspended")).body.data.map((v) => v.name)).toEqual(["Meera"]);
    expect((await list("?skill=driving")).body.pagination.total).toBe(1);
    expect((await list("?q=delhi")).body.data.map((v) => v.name)).toEqual(["Ravi Kumar"]);
    expect((await list("?availability=sleeping")).status).toBe(400);
  });

  it("treats the search text literally (no regex injection)", async () => {
    await createVolunteer({ ngo, name: "Asha" });

    expect((await list("?q=.*")).body.pagination.total).toBe(0);
    expect((await list("?q=(")).status).toBe(200);
  });

  it("never lists another NGO's volunteers", async () => {
    const { ngo: other } = await createNgoMember("admin");
    await createVolunteer({ ngo: other, name: "Outsider" });
    await createVolunteer({ ngo, name: "Mine" });

    expect((await list()).body.data.map((v) => v.name)).toEqual(["Mine"]);
  });
});
