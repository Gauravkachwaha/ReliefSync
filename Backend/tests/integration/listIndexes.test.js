import { describe, expect, it } from "vitest";

import Need from "../../src/models/Need.js";
import NGO from "../../src/models/NGO.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import Volunteer from "../../src/models/Volunteer.js";

// Only the winning plan counts; rejectedPlans may legitimately contain sorts.
const winning = (plan) => JSON.stringify(plan.queryPlanner.winningPlan);
const usesIndex = (plan) => winning(plan).includes("IXSCAN");
const hasSortStage = (plan) => winning(plan).includes('"stage":"SORT"');

describe("list queries are index-backed", () => {
  it("serves newest-first tenant lists from an index without an in-memory sort", async () => {
    await Need.init();
    await Volunteer.init();

    const needPlan = await Need.find({ ngoId: "a".repeat(24) }).sort({ createdAt: -1, _id: -1 }).explain("queryPlanner");
    expect(usesIndex(needPlan)).toBe(true);
    expect(hasSortStage(needPlan)).toBe(false);

    const volunteerPlan = await Volunteer.find({ ngoId: "a".repeat(24), isActive: true })
      .sort({ createdAt: -1, _id: -1 })
      .explain("queryPlanner");
    expect(usesIndex(volunteerPlan)).toBe(true);
    expect(hasSortStage(volunteerPlan)).toBe(false);
  });

  it("serves the NGO queue and audit logs from indexes", async () => {
    await NGO.init();
    await NotificationLog.init();

    const queue = await NGO.find({ verificationStatus: "PENDING" }).sort({ createdAt: -1, _id: -1 }).explain("queryPlanner");
    expect(hasSortStage(queue)).toBe(false);

    const audit = await NotificationLog.find({}).sort({ createdAt: -1, _id: -1 }).explain("queryPlanner");
    expect(usesIndex(audit)).toBe(true);
    expect(hasSortStage(audit)).toBe(false);
  });
});
