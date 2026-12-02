import { beforeEach, describe, expect, it } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import ngoOfferExpiryService from "../../src/services/ngoOfferExpiryService.js";
import ngoRedispatchService from "../../src/services/ngoRedispatchService.js";
import { createComplaint, createNgo } from "../support/factories.js";

const makeNgos = (count, overrides = {}) =>
  Promise.all(Array.from({ length: count }, () => createNgo(overrides)));

const expireAllPending = () =>
  NgoCaseOffer.updateMany(
    { status: "PENDING" },
    { $set: { expiresAt: new Date(Date.now() - 60 * 1000) } },
  );

const offerCount = (complaint) => NgoCaseOffer.countDocuments({ complaintId: complaint._id });

describe("NGO offer waves, expiry and redispatch", () => {
  beforeEach(() => {
    process.env.NGO_DISPATCH_BATCH_SIZE = "2";
    process.env.NGO_HIGH_SEVERITY_DISPATCH_BATCH_SIZE = "2";
  });

  const newComplaint = (overrides = {}) =>
    createComplaint({ status: "READY_FOR_ROUTING", severity: "MEDIUM", ...overrides });

  it("offers the case to the best-ranked NGOs in waves of the configured size", async () => {
    await makeNgos(5);
    const complaint = await newComplaint();

    const result = await ngoRedispatchService.dispatchNextNgoWave({
      complaintId: complaint._id,
      trigger: "INITIAL_ROUTING",
    });

    expect(result).toMatchObject({ dispatched: true, dispatchWave: 1 });
    expect(await offerCount(complaint)).toBe(2);
    expect((await Complaint.findById(complaint._id)).status).toBe("NGOS_NOTIFIED");
  });

  it("never offers a case to the same NGO twice and moves on to the next wave", async () => {
    await makeNgos(5);
    const complaint = await newComplaint();

    await ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "INITIAL_ROUTING" });
    await expireAllPending();
    const sweep = await ngoOfferExpiryService.expirePendingOffers();

    expect(sweep).toMatchObject({ expiredCount: 2, redispatchedCount: 1 });

    const offers = await NgoCaseOffer.find({ complaintId: complaint._id });
    expect(offers).toHaveLength(4);
    expect(new Set(offers.map((offer) => String(offer.ngoId))).size).toBe(4);
    expect(offers.filter((offer) => offer.dispatchWave === 2)).toHaveLength(2);
  });

  it("creates nothing extra when the expiry sweep runs again", async () => {
    await makeNgos(5);
    const complaint = await newComplaint();

    await ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "INITIAL_ROUTING" });
    await expireAllPending();
    await ngoOfferExpiryService.expirePendingOffers();

    const rerun = await ngoOfferExpiryService.expirePendingOffers();

    expect(rerun).toMatchObject({ checkedCount: 0, expiredCount: 0, redispatchedCount: 0 });
    expect(await offerCount(complaint)).toBe(4);
  });

  it("creates one wave when sweeps run concurrently", async () => {
    await makeNgos(6);
    const complaint = await newComplaint();

    await ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "INITIAL_ROUTING" });
    await expireAllPending();

    await Promise.all([
      ngoOfferExpiryService.expirePendingOffers(),
      ngoOfferExpiryService.expirePendingOffers(),
      ngoOfferExpiryService.expirePendingOffers(),
    ]);

    const offers = await NgoCaseOffer.find({ complaintId: complaint._id });
    expect(offers).toHaveLength(4);
    expect(offers.filter((offer) => offer.dispatchWave === 2)).toHaveLength(2);
  });

  it("allows only one concurrent dispatch for a complaint", async () => {
    await makeNgos(6);
    const complaint = await newComplaint();

    const results = await Promise.all([
      ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "OFFER_EXPIRY" }),
      ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "OFFER_EXPIRY" }),
    ]);

    expect(results.filter((result) => result.dispatched)).toHaveLength(1);
    expect(await offerCount(complaint)).toBe(2);
  });

  it("stops redispatching once an NGO has accepted the case", async () => {
    const [accepted] = await makeNgos(3);
    const complaint = await newComplaint({ status: "NGO_ACCEPTED", acceptedNgoId: accepted._id });

    const result = await ngoRedispatchService.dispatchNextNgoWave({
      complaintId: complaint._id,
      trigger: "OFFER_EXPIRY",
    });

    expect(result.dispatched).toBe(false);
    expect(await offerCount(complaint)).toBe(0);
  });

  it("reports when no eligible NGO remains", async () => {
    await createNgo({ supportedCategories: ["FOOD_RELIEF"] });
    await createNgo({ verificationStatus: "PENDING" });
    const complaint = await newComplaint();

    const result = await ngoRedispatchService.dispatchNextNgoWave({
      complaintId: complaint._id,
      trigger: "INITIAL_ROUTING",
    });

    expect(result).toMatchObject({ dispatched: false, reason: "NO_REMAINING_ELIGIBLE_NGOS" });
  });

  it("skips NGOs at capacity and those whose service area does not match", async () => {
    const [full, elsewhere, eligible] = await Promise.all([
      createNgo({ capacityConfig: { maxConcurrentCases: 1 } }),
      createNgo({ serviceAreas: ["Chennai"] }),
      createNgo(),
    ]);
    await createComplaint({ status: "IN_PROGRESS", acceptedNgoId: full._id });
    const complaint = await newComplaint();

    await ngoRedispatchService.dispatchNextNgoWave({ complaintId: complaint._id, trigger: "INITIAL_ROUTING" });

    const offers = await NgoCaseOffer.find({ complaintId: complaint._id });
    expect(offers.map((offer) => String(offer.ngoId))).toEqual([String(eligible._id)]);
    expect(String(elsewhere._id)).not.toBe(String(eligible._id));
  });
});
