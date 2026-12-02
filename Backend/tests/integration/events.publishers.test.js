import { afterEach, beforeEach, describe, expect, it } from "vitest";

import Assignment from "../../src/models/Assignment.js";
import Escalation from "../../src/models/Escalation.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import Complaint from "../../src/models/Complaint.js";
import ngoCaseOfferRepository from "../../src/repositories/ngoCaseOfferRepository.js";
import eventBus from "../../src/services/eventBus.js";
import {
  createComplaint,
  createNgoCaseOffer,
  createNgoMember,
  createVolunteer,
  createVolunteerOffer,
} from "../support/factories.js";

describe("domain events are published by the models", () => {
  let events;
  let off;
  let a;

  const waitFor = async (type, timeoutMs = 1000) => {
    const start = Date.now();
    while (!events.some((e) => e.type === type)) {
      if (Date.now() - start > timeoutMs) throw new Error(`no ${type} event`);
      await new Promise((r) => setTimeout(r, 10));
    }
    return events.find((e) => e.type === type);
  };

  beforeEach(async () => {
    events = [];
    off = eventBus.subscribe((e) => events.push(e));
    a = await createNgoMember("admin");
  });
  afterEach(() => off());

  it("offer.created goes to the offered NGO only", async () => {
    const complaint = await createComplaint();
    const offer = await createNgoCaseOffer({ complaint, ngo: a.ngo });

    const event = await waitFor("offer.created");

    expect(event.audience.ngoIds).toEqual([String(a.ngo._id)]);
    expect(event.data.offerId).toBe(String(offer._id));
    expect(event.audience.superAdmin).toBe(false);
  });

  it("offer.created for a volunteer offer is addressed to that volunteer", async () => {
    const complaint = await createComplaint();
    const volunteer = await createVolunteer({ ngo: a.ngo });
    await createVolunteerOffer({ complaint, ngo: a.ngo, volunteer });

    const event = await waitFor("offer.created");

    expect(event.audience.volunteerIds).toEqual([String(volunteer._id)]);
    expect(event.audience.ngoIds).toEqual([]);
  });

  it("offer.expired is published when a pending offer is expired", async () => {
    const offer = await createNgoCaseOffer({ complaint: await createComplaint(), ngo: a.ngo });
    events.length = 0;

    await ngoCaseOfferRepository.markExpiredIfPending(offer._id, a.ngo._id);

    expect((await waitFor("offer.expired")).audience.ngoIds).toEqual([String(a.ngo._id)]);
  });

  it("does not announce an expiry for an offer that was not pending", async () => {
    const offer = await createNgoCaseOffer({ complaint: await createComplaint(), ngo: a.ngo, status: "ACCEPTED" });
    events.length = 0;

    await ngoCaseOfferRepository.markExpiredIfPending(offer._id, a.ngo._id);
    await new Promise((r) => setTimeout(r, 80));

    expect(events.some((e) => e.type === "offer.expired")).toBe(false);
    expect((await NgoCaseOffer.findById(offer._id)).status).toBe("ACCEPTED");
  });

  it("complaint.status_changed reaches the accepting NGO and super admins", async () => {
    const complaint = await createComplaint({ acceptedNgoId: a.ngo._id, status: "NGO_ACCEPTED" });
    events.length = 0;

    await Complaint.findOneAndUpdate({ _id: complaint._id }, { $set: { status: "IN_PROGRESS" } }, { returnDocument: "after" });
    const event = await waitFor("complaint.status_changed");

    expect(event.data.status).toBe("IN_PROGRESS");
    expect(event.audience.ngoIds).toEqual([String(a.ngo._id)]);
    expect(event.audience.superAdmin).toBe(true);
  });

  it("assignment.updated reaches the NGO and the volunteer", async () => {
    const complaint = await createComplaint({ acceptedNgoId: a.ngo._id, status: "FULLY_ASSIGNED" });
    const volunteer = await createVolunteer({ ngo: a.ngo });
    await Assignment.create({ complaintId: complaint._id, volunteerId: volunteer._id, ngoId: a.ngo._id, assignedBy: a.user._id, status: "assigned" });

    const event = await waitFor("assignment.updated");

    expect(event.audience.ngoIds).toEqual([String(a.ngo._id)]);
    expect(event.audience.volunteerIds).toEqual([String(volunteer._id)]);
  });

  it("escalation.opened is a platform-only event", async () => {
    const complaint = await createComplaint();
    await Escalation.create({ complaintId: complaint._id, reason: "NO_ELIGIBLE_NGO", priority: "HIGH", message: "No NGO available" });

    const event = await waitFor("escalation.opened");

    expect(event.audience).toEqual({ ngoIds: [], volunteerIds: [], superAdmin: true });
  });

  it("carries no personal text in event data", async () => {
    await createComplaint({ acceptedNgoId: a.ngo._id, originalText: "My name is Priya and I live at 12 Lake Road" });

    const event = await waitFor("complaint.status_changed");

    expect(JSON.stringify(event)).not.toMatch(/Priya|Lake Road/);
  });

  describe("bulk writes announce themselves", () => {
    it("cancelling other open offers notifies each affected NGO", async () => {
      const other = await createNgoMember("admin");
      const complaint = await createComplaint();
      const winner = await createNgoCaseOffer({ complaint, ngo: a.ngo });
      await createNgoCaseOffer({ complaint, ngo: other.ngo });
      events.length = 0;

      await ngoCaseOfferRepository.cancelOtherOpenOffers(complaint._id, winner._id);
      const event = await waitFor("offer.cancelled");

      expect(event.audience.ngoIds).toEqual([String(other.ngo._id)]);
      expect(events.filter((e) => e.type === "offer.cancelled")).toHaveLength(1);
    });

    it("expiring an NGO's stale offers announces the expiry only when something expired", async () => {
      const complaint = await createComplaint();
      const stale = await createNgoCaseOffer({ complaint, ngo: a.ngo });
      await NgoCaseOffer.collection.updateOne({ _id: stale._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      events.length = 0;

      await ngoCaseOfferRepository.expirePendingOffersForNgoId(a.ngo._id);
      expect((await waitFor("offer.expired")).audience.ngoIds).toEqual([String(a.ngo._id)]);

      events.length = 0;
      await ngoCaseOfferRepository.expirePendingOffersForNgoId(a.ngo._id);
      await new Promise((r) => setTimeout(r, 80));
      expect(events.some((e) => e.type === "offer.expired")).toBe(false);
    });
  });
});
