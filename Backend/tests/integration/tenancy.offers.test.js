import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import VolunteerOffer from "../../src/models/VolunteerOffer.js";
import {
  authHeader,
  createComplaint,
  createNgoCaseOffer,
  createNgoMember,
  createVolunteerOffer,
  createVolunteerWithAccount,
} from "../support/factories.js";

describe("NGO isolation for profiles and offers", () => {
  let app;
  let ngoA;
  let adminA;
  let ngoB;
  let adminB;
  let offerForA;

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(async () => {
    ({ ngo: ngoA, user: adminA } = await createNgoMember("admin"));
    ({ ngo: ngoB, user: adminB } = await createNgoMember("admin"));

    const complaint = await createComplaint();
    offerForA = await createNgoCaseOffer({ complaint, ngo: ngoA });
  });

  it("returns only the caller's own NGO profile", async () => {
    const res = await request(app).get("/api/ngo/me").set(authHeader(adminB));

    expect(res.status).toBe(200);
    expect(String(res.body.data._id)).toBe(String(ngoB._id));
  });

  it("does not list another NGO's case offers", async () => {
    const res = await request(app).get("/api/ngo/case-offers").set(authHeader(adminB));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("does not let an NGO respond to another NGO's case offer", async () => {
    const res = await request(app)
      .patch(`/api/ngo/case-offers/${offerForA._id}/respond`)
      .set(authHeader(adminB))
      .send({ decision: "ACCEPT" });

    expect(res.status).toBe(404);

    const unchanged = await NgoCaseOffer.findById(offerForA._id);
    expect(unchanged.status).toBe("PENDING");
  });

  it("lets the owning NGO see its offer", async () => {
    const res = await request(app).get("/api/ngo/case-offers").set(authHeader(adminA));

    expect(res.body.data.map((offer) => String(offer._id))).toEqual([String(offerForA._id)]);
  });

  it("isolates volunteer offers between NGOs and volunteers", async () => {
    const complaint = await createComplaint({ status: "VOLUNTEER_MATCHING", acceptedNgoId: ngoA._id });
    const { volunteer: volunteerA } = await createVolunteerWithAccount(ngoA);
    const { user: volunteerUserB } = await createVolunteerWithAccount(ngoB);
    const offer = await createVolunteerOffer({ complaint, ngo: ngoA, volunteer: volunteerA });

    const listB = await request(app).get("/api/volunteer-offers/ngo").set(authHeader(adminB));
    expect(listB.status).toBe(200);
    expect(listB.body.data).toEqual([]);

    const respond = await request(app)
      .patch(`/api/volunteer-offers/${offer._id}/respond`)
      .set(authHeader(volunteerUserB))
      .send({ decision: "ACCEPT" });
    expect(respond.status).toBe(404);

    const unchanged = await VolunteerOffer.findById(offer._id);
    expect(unchanged.status).toBe("PENDING");
  });
});
