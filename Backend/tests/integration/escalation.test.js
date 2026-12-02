import { beforeEach, describe, expect, it } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import escalationService from "../../src/services/escalationService.js";
import { createComplaint, createNgo } from "../support/factories.js";

describe("escalation sweep", () => {
  beforeEach(() => {
    process.env.ESCALATION_INITIAL_GRACE_MINUTES = "2";
  });

  const stalledComplaint = async (overrides = {}) => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED", ...overrides });
    // updatedAt is managed by Mongoose, so age it directly in the collection.
    await Complaint.collection.updateOne(
      { _id: complaint._id },
      { $set: { updatedAt: new Date(Date.now() - 30 * 60 * 1000) } },
    );
    return complaint;
  };

  it("escalates a stalled case with no candidate NGO", async () => {
    const complaint = await stalledComplaint();

    const result = await escalationService.runSweep();

    expect(result.ngo.createdCount).toBe(1);

    const escalation = await Escalation.findOne({ complaintId: complaint._id });
    expect(escalation).toMatchObject({ reason: "NO_ELIGIBLE_NGO", isActive: true, status: "OPEN" });
  });

  it("creates a single active escalation however often the sweep runs", async () => {
    const complaint = await stalledComplaint();

    await escalationService.runSweep();
    await escalationService.runSweep();
    await Promise.all([escalationService.runSweep(), escalationService.runSweep()]);

    expect(await Escalation.countDocuments({ complaintId: complaint._id, isActive: true })).toBe(1);
    expect(
      await NotificationLog.countDocuments({
        idempotencyKey: `escalation-${complaint._id}-NO_ELIGIBLE_NGO`,
      }),
    ).toBe(1);
  });

  it("ignores cases within the grace period or with a pending offer", async () => {
    await createComplaint({ status: "NGOS_NOTIFIED" });

    const withOffer = await stalledComplaint();
    const ngo = await createNgo();
    await NgoCaseOffer.create({
      complaintId: withOffer._id,
      ngoId: ngo._id,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const result = await escalationService.runSweep();

    expect(result.ngo.createdCount).toBe(0);
    expect(await Escalation.countDocuments()).toBe(0);
  });

  it("does nothing when escalation is disabled", async () => {
    process.env.ESCALATION_ENABLED = "false";
    await stalledComplaint();

    try {
      const result = await escalationService.runSweep();
      expect(result.enabled).toBe(false);
      expect(await Escalation.countDocuments()).toBe(0);
    } finally {
      delete process.env.ESCALATION_ENABLED;
    }
  });

  it("allows a new escalation after the previous one is resolved", async () => {
    const complaint = await stalledComplaint();
    await escalationService.runSweep();

    await Escalation.updateOne(
      { complaintId: complaint._id },
      { $set: { status: "RESOLVED", isActive: false } },
    );
    await escalationService.runSweep();

    expect(await Escalation.countDocuments({ complaintId: complaint._id })).toBe(2);
    expect(await Escalation.countDocuments({ complaintId: complaint._id, isActive: true })).toBe(1);
  });
});
