import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Complaint from "../../src/models/Complaint.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import {
  authHeader,
  createComplaint,
  createNgoCaseOffer,
  createNgoMember,
} from "../support/factories.js";

describe("concurrent NGO case acceptance", () => {
  let app;

  beforeAll(() => {
    app = createApp();
  });

  const accept = (admin, offer) =>
    request(app)
      .patch(`/api/ngo/case-offers/${offer._id}/respond`)
      .set(authHeader(admin))
      .send({ decision: "ACCEPT" });

  it("lets exactly one of several NGOs claim a case", async () => {
    const complaint = await createComplaint();
    const members = await Promise.all([1, 2, 3, 4].map(() => createNgoMember("admin")));
    const offers = await Promise.all(
      members.map(({ ngo }) => createNgoCaseOffer({ complaint, ngo })),
    );

    const responses = await Promise.all(
      members.map(({ user }, index) => accept(user, offers[index])),
    );

    const winners = responses.filter((res) => res.status === 200);
    const losers = responses.filter((res) => res.status === 409);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(members.length - 1);

    const claimed = await Complaint.findById(complaint._id);
    const winnerIndex = responses.indexOf(winners[0]);
    expect(claimed.status).not.toBe("NGOS_NOTIFIED");
    expect(String(claimed.acceptedNgoId)).toBe(String(members[winnerIndex].ngo._id));

    const finalOffers = await NgoCaseOffer.find({ complaintId: complaint._id });
    expect(finalOffers.filter((offer) => offer.status === "ACCEPTED")).toHaveLength(1);
    expect(finalOffers.filter((offer) => offer.status === "PENDING")).toHaveLength(0);
  });

  it("rejects a second acceptance after the case is claimed", async () => {
    const complaint = await createComplaint();
    const first = await createNgoMember("admin");
    const second = await createNgoMember("admin");
    const firstOffer = await createNgoCaseOffer({ complaint, ngo: first.ngo });
    const secondOffer = await createNgoCaseOffer({ complaint, ngo: second.ngo });

    expect((await accept(first.user, firstOffer)).status).toBe(200);

    const late = await accept(second.user, secondOffer);
    expect(late.status).toBe(409);

    const cancelled = await NgoCaseOffer.findById(secondOffer._id);
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("does not accept the same offer twice", async () => {
    const complaint = await createComplaint();
    const { ngo, user } = await createNgoMember("admin");
    const offer = await createNgoCaseOffer({ complaint, ngo });

    const responses = await Promise.all([accept(user, offer), accept(user, offer)]);

    expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("refuses an expired offer", async () => {
    const complaint = await createComplaint();
    const { ngo, user } = await createNgoMember("admin");
    const offer = await createNgoCaseOffer({
      complaint,
      ngo,
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const res = await accept(user, offer);

    expect(res.status).toBe(410);
    expect((await NgoCaseOffer.findById(offer._id)).status).toBe("EXPIRED");
    expect((await Complaint.findById(complaint._id)).acceptedNgoId).toBeNull();
  });
});
