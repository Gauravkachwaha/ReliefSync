import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import { percentile } from "../../src/services/operationsMetricsService.js";
import {
  authHeader,
  createComplaint,
  createNgoCaseOffer,
  createNgoMember,
  createUser,
  createVolunteer,
} from "../support/factories.js";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

// Offers are created "now" and then backdated so the response time is exact.
const respondedOffer = async (complaint, ngo, minutes, { ageMs = HOUR } = {}) => {
  const offer = await createNgoCaseOffer({ complaint, ngo, status: "ACCEPTED" });
  const createdAt = new Date(Date.now() - ageMs);
  await NgoCaseOffer.collection.updateOne({ _id: offer._id }, { $set: { createdAt, respondedAt: new Date(createdAt.getTime() + minutes * MIN) } });
  return offer;
};

describe("operations metrics", () => {
  let app;
  let a;
  let b;

  beforeEach(async () => {
    app = createApp();
    a = await createNgoMember("admin");
    b = await createNgoMember("admin");

    // NGO A: five responded offers taking 1, 2, 3, 4 and 10 minutes, plus one still pending.
    for (const minutes of [1, 2, 3, 4, 10]) await respondedOffer(await createComplaint(), a.ngo, minutes);
    await createNgoCaseOffer({ complaint: await createComplaint(), ngo: a.ngo });
    // NGO B has one slow response that must never leak into A's numbers.
    await respondedOffer(await createComplaint(), b.ngo, 500);

    // Unresolved work for A: 1 critical, 2 high (the 3 assignment cases below add 3 low); resolved and B cases do not count.
    await createComplaint({ acceptedNgoId: a.ngo._id, status: "IN_PROGRESS", severity: "CRITICAL" });
    await createComplaint({ acceptedNgoId: a.ngo._id, status: "VOLUNTEER_MATCHING", severity: "HIGH" });
    await createComplaint({ acceptedNgoId: a.ngo._id, status: "NGO_ACCEPTED", severity: "HIGH" });
    await createComplaint({ acceptedNgoId: a.ngo._id, status: "RESOLVED", severity: "CRITICAL" });
    await createComplaint({ acceptedNgoId: b.ngo._id, status: "IN_PROGRESS", severity: "CRITICAL" });

    // Assignments: one overdue (open, 48h old), one recent, one old but completed.
    const volunteer = await createVolunteer({ ngo: a.ngo });
    const makeAssignment = async (status, ageHours) => {
      const complaint = await createComplaint({ acceptedNgoId: a.ngo._id, status: "IN_PROGRESS", severity: "LOW" });
      const assignment = await Assignment.create({ complaintId: complaint._id, volunteerId: volunteer._id, ngoId: a.ngo._id, assignedBy: a.user._id, status });
      await Assignment.collection.updateOne({ _id: assignment._id }, { $set: { createdAt: new Date(Date.now() - ageHours * HOUR) } });
    };
    await makeAssignment("in_progress", 48);
    await makeAssignment("assigned", 1);
    await makeAssignment("completed", 72);

    // Notifications: two failures for A inside the period, one too old, one for B.
    const log = (ngo, status) => NotificationLog.create({ type: "NGO_CASE_OFFER", recipientType: "NGO", subject: "s", message: "m", channel: "CONSOLE", ngoId: ngo._id, status });
    await log(a.ngo, "FAILED");
    await log(a.ngo, "FAILED");
    await log(a.ngo, "SENT");
    await log(b.ngo, "FAILED");
    const old = await log(a.ngo, "FAILED");
    await NotificationLog.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date(Date.now() - 40 * 24 * HOUR) } });
  });

  const ngoGet = (query = "", user = a.user) => request(app).get(`/api/dashboard/operations${query}`).set(authHeader(user));

  describe("percentile helper", () => {
    it("uses nearest-rank and handles empty input", () => {
      expect(percentile([1, 2, 3, 4, 10], 50)).toBe(3);
      expect(percentile([1, 2, 3, 4, 10], 90)).toBe(10);
      expect(percentile([], 50)).toBeNull();
    });
  });

  describe("NGO scope", () => {
    it("matches the seeded fixtures exactly", async () => {
      const res = await ngoGet("?period=7d");

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.offerResponse).toEqual({ responded: 5, p50Minutes: 3, p90Minutes: 10 });
      expect(data.unresolvedBySeverity).toMatchObject({ CRITICAL: 1, HIGH: 2, LOW: 3 });
      expect(data.unresolvedTotal).toBe(6);
      expect(data.overdueAssignments).toBe(1);
      expect(data.failedNotifications).toBe(2);
      expect(data.offersPerDay.reduce((n, d) => n + d.offers, 0)).toBe(6);
      expect(data.offersPerDay).toHaveLength(7);
    });

    it("never includes another NGO's numbers", async () => {
      const res = await ngoGet();

      expect(res.body.data.offerResponse.p90Minutes).toBe(10);
      expect(res.body.data.failedNotifications).toBe(2);
    });

    it("refuses another NGO's id with 403 and accepts its own", async () => {
      const other = await ngoGet(`?ngoId=${b.ngo._id}`);
      const own = await ngoGet(`?ngoId=${a.ngo._id}`);

      expect(other.status).toBe(403);
      expect(own.status).toBe(200);
    });

    it("narrows unresolved cases by severity", async () => {
      const res = await ngoGet("?severity=HIGH");

      expect(res.body.data.unresolvedBySeverity).toMatchObject({ CRITICAL: 0, HIGH: 2, MEDIUM: 0, LOW: 0 });
      expect(res.body.data.unresolvedTotal).toBe(2);
    });

    it("limits time-based figures to the period", async () => {
      const res = await ngoGet("?period=24h");

      expect(res.body.data.offersPerDay).toHaveLength(1);
      // The 40-day-old failure is outside every period; the others are inside 24h.
      expect(res.body.data.failedNotifications).toBe(2);
    });

    it("rejects invalid filters with 400 and unauthenticated calls with 401", async () => {
      expect((await ngoGet("?period=1y")).status).toBe(400);
      expect((await ngoGet("?severity=URGENT")).status).toBe(400);
      expect((await ngoGet("?ngoId=not-an-id")).status).toBe(400);
      expect((await request(app).get("/api/dashboard/operations")).status).toBe(401);
    });

    it("is closed to volunteers and super admins on the NGO route", async () => {
      const volunteerUser = await createUser({ role: "volunteer", ngo: a.ngo });
      const superAdmin = await createUser({ role: "super_admin" });

      expect((await ngoGet("", volunteerUser)).status).toBe(403);
      expect((await ngoGet("", superAdmin)).status).toBe(403);
    });

    it("returns zeros and nulls, not errors, for an NGO with no activity", async () => {
      const quiet = await createNgoMember("admin");

      const res = await ngoGet("", quiet.user);

      expect(res.status).toBe(200);
      expect(res.body.data.offerResponse).toEqual({ responded: 0, p50Minutes: null, p90Minutes: null });
      expect(res.body.data.unresolvedTotal).toBe(0);
    });
  });

  describe("super admin scope", () => {
    let superAdmin;
    const adminGet = (query = "") => request(app).get(`/api/super-admin/operations${query}`).set(authHeader(superAdmin));

    beforeEach(async () => {
      superAdmin = await createUser({ role: "super_admin" });
    });

    it("sums the platform when no ngoId is given", async () => {
      const res = await adminGet();

      expect(res.status).toBe(200);
      expect(res.body.data.offerResponse.responded).toBe(6);
      expect(res.body.data.failedNotifications).toBe(3);
      expect(res.body.data.unresolvedBySeverity.CRITICAL).toBe(2);
    });

    it("filters to one NGO with ngoId", async () => {
      const res = await adminGet(`?ngoId=${b.ngo._id}`);

      expect(res.body.data.offerResponse).toMatchObject({ responded: 1, p50Minutes: 500 });
      expect(res.body.data.failedNotifications).toBe(1);
    });

    it("is closed to NGO admins", async () => {
      const res = await request(app).get("/api/super-admin/operations").set(authHeader(a.user));
      expect(res.status).toBe(403);
    });
  });
});
