import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import Complaint from "../../src/models/Complaint.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import VolunteerOffer from "../../src/models/VolunteerOffer.js";
import {
  authHeader,
  createComplaint,
  createNgo,
  createNgoCaseOffer,
  createNgoMember,
  createVolunteerOffer,
  createVolunteerWithAccount,
} from "../support/factories.js";

describe("offers check verification when accepted", () => {
  let app;

  beforeAll(() => {
    app = createApp();
  });

  const acceptCaseOffer = (user, offer) =>
    request(app)
      .patch(`/api/ngo/case-offers/${offer._id}/respond`)
      .set(authHeader(user))
      .send({ decision: "ACCEPT" });

  const acceptVolunteerOffer = (user, offer) =>
    request(app)
      .patch(`/api/volunteer-offers/${offer._id}/respond`)
      .set(authHeader(user))
      .send({ decision: "ACCEPT" });

  it("refuses a case offer from an NGO that is no longer verified", async () => {
    const complaint = await createComplaint();
    const { ngo, user } = await createNgoMember("admin", {
      verificationStatus: "REJECTED",
    });
    const offer = await createNgoCaseOffer({ complaint, ngo });

    const res = await acceptCaseOffer(user, offer);

    expect(res.status).toBe(403);
    expect((await NgoCaseOffer.findById(offer._id)).status).toBe("CANCELLED");
    expect((await Complaint.findById(complaint._id)).acceptedNgoId).toBeNull();
  });

  it("refuses a volunteer offer from a suspended volunteer", async () => {
    const ngo = await createNgo();
    const complaint = await createComplaint({
      status: "VOLUNTEER_MATCHING",
      acceptedNgoId: ngo._id,
      requiredPeople: 1,
    });
    const { user, volunteer } = await createVolunteerWithAccount(ngo, {
      verificationStatus: "SUSPENDED",
    });
    const offer = await createVolunteerOffer({ complaint, ngo, volunteer });

    const res = await acceptVolunteerOffer(user, offer);

    expect(res.status).toBe(403);
    expect(await Assignment.countDocuments({ complaintId: complaint._id })).toBe(0);
    expect((await VolunteerOffer.findById(offer._id)).status).toBe("PENDING");
  });

  // The profile lookup already filters on isActive, so an inactive volunteer is
  // treated as not linked (404). This guards that behaviour.
  it("refuses a volunteer offer from an inactive volunteer", async () => {
    const ngo = await createNgo();
    const complaint = await createComplaint({
      status: "VOLUNTEER_MATCHING",
      acceptedNgoId: ngo._id,
      requiredPeople: 1,
    });
    const { user, volunteer } = await createVolunteerWithAccount(ngo, {
      isActive: false,
    });
    const offer = await createVolunteerOffer({ complaint, ngo, volunteer });

    const res = await acceptVolunteerOffer(user, offer);

    expect(res.status).toBe(404);
    expect(await Assignment.countDocuments({ complaintId: complaint._id })).toBe(0);
  });
});
