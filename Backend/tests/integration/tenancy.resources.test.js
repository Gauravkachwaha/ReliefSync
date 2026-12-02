import request from "supertest";
import mongoose from "mongoose";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import CommunityReport from "../../src/models/CommunityReport.js";
import Need from "../../src/models/Need.js";
import Volunteer from "../../src/models/Volunteer.js";
import { authHeader, createNgoMember, createVolunteer } from "../support/factories.js";

describe("NGO isolation for rosters, needs, reports and assignments", () => {
  let app;
  let ngoA;
  let adminA;
  let adminB;
  let volunteerA;
  let report;
  let need;
  let assignment;

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(async () => {
    ({ ngo: ngoA, user: adminA } = await createNgoMember("admin"));
    ({ user: adminB } = await createNgoMember("admin"));

    volunteerA = await createVolunteer({ ngo: ngoA });
    report = await CommunityReport.create({
      title: "Flood report",
      rawText: "Water levels rising in ward 4",
      ngoId: ngoA._id,
      submittedBy: adminA._id,
    });
    need = await Need.create({
      reportId: report._id,
      title: "Boats needed",
      ngoId: ngoA._id,
      extractedData: { summary: "Boats needed" },
      priority: "high",
    });
    assignment = await Assignment.create({
      needId: need._id,
      volunteerId: volunteerA._id,
      ngoId: ngoA._id,
      assignedBy: adminA._id,
      status: "assigned",
    });
  });

  it("does not list another NGO's volunteers", async () => {
    const res = await request(app).get("/api/volunteers").set(authHeader(adminB));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("does not expose or modify another NGO's volunteer", async () => {
    const read = await request(app).get(`/api/volunteers/${volunteerA._id}`).set(authHeader(adminB));
    expect(read.status).toBe(404);

    const update = await request(app)
      .put(`/api/volunteers/${volunteerA._id}`)
      .set(authHeader(adminB))
      .send({ name: "Hijacked" });
    expect(update.status).toBe(404);

    const account = await request(app)
      .post(`/api/volunteers/${volunteerA._id}/account`)
      .set(authHeader(adminB))
      .send({ password: "Password123!" });
    expect(account.status).toBe(404);

    const unchanged = await Volunteer.findById(volunteerA._id);
    expect(unchanged.name).toBe(volunteerA.name);
    expect(unchanged.userId).toBeNull();
  });

  it("does not expose another NGO's needs", async () => {
    const list = await request(app).get("/api/needs").set(authHeader(adminB));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);

    const read = await request(app).get(`/api/needs/${need._id}`).set(authHeader(adminB));
    expect(read.status).toBe(404);
  });

  it("does not expose another NGO's situation reports", async () => {
    const list = await request(app).get("/api/reports").set(authHeader(adminB));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);

    const read = await request(app).get(`/api/reports/${report._id}`).set(authHeader(adminB));
    expect(read.status).toBe(404);
  });

  it("does not list or update another NGO's assignments", async () => {
    const list = await request(app).get("/api/assignments").set(authHeader(adminB));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);

    const update = await request(app)
      .put(`/api/assignments/${assignment._id}/status`)
      .set(authHeader(adminB))
      .send({ status: "in_progress" });
    expect(update.status).toBe(404);

    const unchanged = await Assignment.findById(assignment._id);
    expect(unchanged.status).toBe("assigned");
  });

  it("does not recommend volunteers for another NGO's need", async () => {
    const res = await request(app)
      .get(`/api/matching/needs/${need._id}/recommendations`)
      .set(authHeader(adminB));

    expect(res.status).toBe(404);
  });

  it("returns 404 rather than leaking existence for unknown ids", async () => {
    const res = await request(app)
      .get(`/api/needs/${new mongoose.Types.ObjectId()}`)
      .set(authHeader(adminA));

    expect(res.status).toBe(404);
  });
});
