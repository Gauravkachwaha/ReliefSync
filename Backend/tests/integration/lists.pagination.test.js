import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import CommunityReport from "../../src/models/CommunityReport.js";
import Need from "../../src/models/Need.js";
import { authHeader, createNgoMember, createVolunteer } from "../support/factories.js";

describe("paginated needs, reports and assignments", () => {
  let app;
  let ngo;
  let admin;
  let other;
  let report;

  const makeNeed = (owner, overrides = {}) =>
    Need.create({
      reportId: report._id,
      title: "Need",
      ngoId: owner._id,
      extractedData: { summary: "s" },
      priority: "medium",
      ...overrides,
    });

  beforeEach(async () => {
    app = createApp();
    ({ ngo, user: admin } = await createNgoMember("admin"));
    ({ ngo: other } = await createNgoMember("admin"));
    report = await CommunityReport.create({ title: "R", rawText: "t", ngoId: ngo._id, submittedBy: admin._id });
  });

  const get = (url) => request(app).get(url).set(authHeader(admin));

  it("paginates needs, filters by status/priority and stays tenant-scoped", async () => {
    for (let i = 0; i < 5; i += 1) await makeNeed(ngo, { priority: i < 2 ? "critical" : "low" });
    await makeNeed(ngo, { status: "completed" });
    await makeNeed(other);

    const page = await get("/api/needs?limit=4&page=2");
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 4, total: 6, totalPages: 2, hasMore: false });
    expect(page.body.count).toBe(2);

    expect((await get("/api/needs?priority=critical")).body.pagination.total).toBe(2);
    expect((await get("/api/needs?status=completed")).body.pagination.total).toBe(1);
    expect((await get("/api/needs?priority=urgent")).status).toBe(400);
    expect((await get("/api/needs?limit=101")).status).toBe(400);
  });

  it("paginates reports", async () => {
    await CommunityReport.create({ title: "R2", rawText: "t", ngoId: ngo._id, submittedBy: admin._id });
    await CommunityReport.create({ title: "Other", rawText: "t", ngoId: other._id, submittedBy: admin._id });

    const res = await get("/api/reports?limit=1");

    expect(res.body.pagination).toMatchObject({ total: 2, totalPages: 2, hasMore: true });
    expect(res.body.data).toHaveLength(1);
  });

  it("paginates assignments with populated references and filters by status", async () => {
    const need = await makeNeed(ngo);
    const volunteer = await createVolunteer({ ngo });
    await Assignment.create({ needId: need._id, volunteerId: volunteer._id, ngoId: ngo._id, assignedBy: admin._id, status: "assigned" });
    await Assignment.create({ needId: need._id, volunteerId: volunteer._id, ngoId: ngo._id, assignedBy: admin._id, status: "cancelled" });

    const all = await get("/api/assignments");
    expect(all.body.pagination.total).toBe(2);
    expect(all.body.data[0].volunteerId.name).toBe(volunteer.name);

    expect((await get("/api/assignments?status=cancelled")).body.pagination.total).toBe(1);
    expect((await get("/api/assignments?status=flying")).status).toBe(400);
  });
});
