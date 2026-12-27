import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import VolunteerOffer from "../../src/models/VolunteerOffer.js";
import ngoRedispatchService from "../../src/services/ngoRedispatchService.js";
import volunteerOfferService from "../../src/services/volunteerOfferService.js";
import {
  authHeader,
  createComplaint,
  createNgo,
  createNgoCaseOffer,
  createNgoMember,
  createUser,
  createVolunteerOffer,
  createVolunteerWithAccount,
} from "../support/factories.js";

describe("open offers stop when an NGO or volunteer loses standing", () => {
  let app;

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("cancels an NGO's pending offers and redispatches the affected case", async () => {
    const complaint = await createComplaint();
    const { ngo } = await createNgoMember("admin");
    const offer = await createNgoCaseOffer({ complaint, ngo });
    const admin = await createUser({ role: "super_admin" });

    const redispatchSpy = vi
      .spyOn(ngoRedispatchService, "dispatchNextNgoWave")
      .mockResolvedValue({ dispatched: false });

    const res = await request(app)
      .patch(`/api/super-admin/ngos/${ngo._id}/verification`)
      .set(authHeader(admin))
      .send({ verificationStatus: "REJECTED" });

    expect(res.status).toBe(200);
    expect((await NgoCaseOffer.findById(offer._id)).status).toBe("CANCELLED");
    expect(redispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ complaintId: String(complaint._id) }),
    );
  });

  it("cancels a suspended volunteer's pending offers and redispatches their cases", async () => {
    const ngo = await createNgo();
    const complaint = await createComplaint({
      status: "VOLUNTEER_MATCHING",
      acceptedNgoId: ngo._id,
      requiredPeople: 1,
    });
    const { volunteer } = await createVolunteerWithAccount(ngo);
    const offer = await createVolunteerOffer({ complaint, ngo, volunteer });
    const admin = await createUser({ role: "admin", ngo });

    const redispatchSpy = vi
      .spyOn(volunteerOfferService, "reDispatchForExpiredOffers")
      .mockResolvedValue(undefined);

    const res = await request(app)
      .put(`/api/volunteers/${volunteer._id}`)
      .set(authHeader(admin))
      .send({ verificationStatus: "SUSPENDED" });

    expect(res.status).toBe(200);
    expect((await VolunteerOffer.findById(offer._id)).status).toBe("CANCELLED");
    expect(redispatchSpy).toHaveBeenCalledWith([
      expect.objectContaining({ complaintId: complaint._id }),
    ]);
  });
});
