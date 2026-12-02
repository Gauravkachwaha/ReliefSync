import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Complaint from "../../src/models/Complaint.js";
import NGO from "../../src/models/NGO.js";
import ngoRedispatchService from "../../src/services/ngoRedispatchService.js";
import volunteerMatchingService from "../../src/services/volunteerMatchingService.js";
import { toPoint } from "../../src/utils/geo.js";
import { mockAiService } from "../support/fakes.js";
import { authHeader, createComplaint, createNgo, createNgoMember, createVolunteer, DEFAULT_TRACKING_TOKEN } from "../support/factories.js";

const CONNAUGHT_PLACE = { latitude: 28.6315, longitude: 77.2167 };
const NOIDA = { latitude: 28.5355, longitude: 77.391 }; // ~20 km away
const GURUGRAM = { latitude: 28.4595, longitude: 77.0266 }; // ~26 km away
const MUMBAI = { latitude: 19.076, longitude: 72.8777 };

describe("location-based matching", () => {
  let app;

  beforeEach(() => {
    app = createApp();
    mockAiService();
  });
  afterEach(() => {
    delete process.env.LOCATION_MAX_ACCURACY_M;
  });

  describe("citizen coordinates", () => {
    const submit = (body) => request(app).post("/api/public/complaints").send({ text: "Two people injured after a wall collapsed, need first aid", locationHint: "Delhi", ...body });

    it("stores an opt-in point and never returns it on public tracking", async () => {
      const res = await submit({ ...CONNAUGHT_PLACE, locationAccuracyM: 35 });
      expect(res.status).toBe(201);

      const stored = await Complaint.findOne({ complaintId: res.body.data.complaintId });
      expect(stored.location.coordinates).toEqual([77.2167, 28.6315]);
      expect(stored.locationAccuracyM).toBe(35);

      const tracked = await request(app).get(`/api/public/complaints/${res.body.data.complaintId}`).set("X-Tracking-Token", res.body.data.trackingToken);
      expect(tracked.status).toBe(200);
      expect(JSON.stringify(tracked.body)).not.toMatch(/77\.2167|28\.6315|coordinates/);
    });

    it("drops a fix that is too imprecise instead of storing it", async () => {
      const res = await submit({ ...CONNAUGHT_PLACE, locationAccuracyM: 12000 });

      const stored = await Complaint.findOne({ complaintId: res.body.data.complaintId });
      expect(stored.location?.coordinates).toBeUndefined();
    });

    it("works exactly as before without coordinates", async () => {
      const res = await submit({});
      expect(res.status).toBe(201);
      expect((await Complaint.findOne({ complaintId: res.body.data.complaintId })).location?.coordinates).toBeUndefined();
    });

    it("rejects out-of-range values and a lone latitude", async () => {
      expect((await submit({ latitude: 91, longitude: 77 })).status).toBe(400);
      expect((await submit({ latitude: 28, longitude: 181 })).status).toBe(400);
      expect((await submit({ latitude: 28.6 })).status).toBe(400);
      expect((await submit({ latitude: "28.6", longitude: "77.2" })).status).toBe(400);
      expect((await submit({ ...CONNAUGHT_PLACE, locationAccuracyM: -5 })).status).toBe(400);
    });

    it("does not show the point in NGO offer lists before acceptance", async () => {
      const { ngo, user } = await createNgoMember("admin");
      const complaint = await createComplaint({ location: toPoint(CONNAUGHT_PLACE.latitude, CONNAUGHT_PLACE.longitude) });
      const { createNgoCaseOffer } = await import("../support/factories.js");
      await createNgoCaseOffer({ complaint, ngo });

      const res = await request(app).get("/api/ngo/case-offers?status=PENDING").set(authHeader(user));

      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain("coordinates");
    });

    it("keeps the tracking token flow unaffected", () => {
      expect(DEFAULT_TRACKING_TOKEN).toHaveLength(64);
    });
  });

  describe("NGO ranking", () => {
    const ngoAt = (name, point, extra = {}) =>
      createNgo({ name, serviceAreas: ["Lucknow"], supportedCategories: ["MEDICAL_SUPPORT"], reliabilityScore: 50, responseSlaMinutes: 60, ...(point && { serviceCenter: toPoint(point.latitude, point.longitude) }), ...extra });

    it("prefers the nearer NGO when both sides have coordinates", async () => {
      await ngoAt("Far NGO", GURUGRAM, { serviceRadiusKm: 50 });
      await ngoAt("Near NGO", CONNAUGHT_PLACE, { serviceRadiusKm: 50 });
      const complaint = await createComplaint({ location: toPoint(28.632, 77.218), locationAccuracyM: 20 });

      const ranked = await ngoRedispatchService.findRankedEligibleNgos(complaint, []);

      expect(ranked.map((r) => r.ngo.name)).toEqual(["Near NGO", "Far NGO"]);
      expect(ranked[0].distanceKm).toBeLessThan(1);
    });

    it("gives no distance bonus beyond the NGO's radius but keeps text matching", async () => {
      await ngoAt("Mumbai NGO", MUMBAI, { serviceRadiusKm: 30 });
      const complaint = await createComplaint({ location: toPoint(CONNAUGHT_PLACE.latitude, CONNAUGHT_PLACE.longitude) });

      const [only] = await ngoRedispatchService.findRankedEligibleNgos(complaint, []);
      const textOnly = await ngoRedispatchService.findRankedEligibleNgos(await createComplaint(), []);

      expect(only.distanceKm).toBeGreaterThan(1000);
      expect(only.finalScore).toBe(textOnly[0].finalScore);
    });

    it("scores exactly as before when the complaint has no coordinates (no regression)", async () => {
      await ngoAt("A", CONNAUGHT_PLACE);
      await ngoAt("B", null);
      await ngoAt("C", NOIDA);
      const complaint = await createComplaint();

      const ranked = await ngoRedispatchService.findRankedEligibleNgos(complaint, []);

      // The text-only formula: location 100 (exact "Lucknow", the factory default) + capacity 25
      // + response 0 (60 min SLA). Having a service centre changes nothing without a complaint point.
      expect(ranked.map((r) => [r.ngo.name, r.finalScore, r.distanceKm])).toEqual([
        ["A", 125, null],
        ["B", 125, null],
        ["C", 125, null],
      ]);
    });

    it("treats an imprecise complaint location as absent", async () => {
      await ngoAt("Near NGO", CONNAUGHT_PLACE);
      const complaint = await createComplaint({ location: toPoint(CONNAUGHT_PLACE.latitude, CONNAUGHT_PLACE.longitude), locationAccuracyM: 9000 });

      const [ranked] = await ngoRedispatchService.findRankedEligibleNgos(complaint, []);

      expect(ranked.distanceKm).toBeNull();
    });

    it("uses the default radius for an NGO with a centre but no radius", async () => {
      await ngoAt("No radius", NOIDA);
      const complaint = await createComplaint({ location: toPoint(CONNAUGHT_PLACE.latitude, CONNAUGHT_PLACE.longitude) });

      const [ranked] = await ngoRedispatchService.findRankedEligibleNgos(complaint, []);
      const textOnly = (await ngoRedispatchService.findRankedEligibleNgos(await createComplaint(), []))[0];

      expect(ranked.finalScore).toBeGreaterThan(textOnly.finalScore);
    });
  });

  describe("volunteer ranking", () => {
    let ngo;
    beforeEach(async () => {
      ngo = await NGO.create({ name: "Vol NGO", email: `v-${Date.now()}@example.test`, verificationStatus: "VERIFIED" });
    });

    it("adds a distance bonus and a reason only when both points exist", async () => {
      const near = await createVolunteer({ ngo, baseLocation: toPoint(28.63, 77.22) });
      const unknown = await createVolunteer({ ngo });
      const complaint = await createComplaint({ location: toPoint(CONNAUGHT_PLACE.latitude, CONNAUGHT_PLACE.longitude), requiredSkills: ["first aid"] });

      const withPoint = volunteerMatchingService.buildCandidate(complaint, near.toObject());
      const without = volunteerMatchingService.buildCandidate(complaint, unknown.toObject());

      expect(withPoint.matchScore).toBeGreaterThan(without.matchScore);
      expect(withPoint.matchReasons.join(" ")).toMatch(/km from the incident/);
      expect(without.distanceKm).toBeNull();
    });

    it("leaves the score unchanged when the complaint has no coordinates", async () => {
      const volunteer = await createVolunteer({ ngo, baseLocation: toPoint(28.63, 77.22) });
      const plain = await createVolunteer({ ngo });
      const complaint = await createComplaint({ requiredSkills: ["first aid"] });

      expect(volunteerMatchingService.buildCandidate(complaint, volunteer.toObject()).matchScore).toBe(
        volunteerMatchingService.buildCandidate(complaint, plain.toObject()).matchScore,
      );
    });
  });

  describe("profiles", () => {
    it("lets an NGO set and clear its service centre and radius", async () => {
      const { user, ngo } = await createNgoMember("admin");
      const set = await request(app).patch("/api/ngo/me").set(authHeader(user)).send({ serviceCenter: CONNAUGHT_PLACE, serviceRadiusKm: 25 });
      expect(set.status).toBe(200);
      expect((await NGO.findById(ngo._id)).serviceCenter.coordinates).toEqual([77.2167, 28.6315]);

      const cleared = await request(app).patch("/api/ngo/me").set(authHeader(user)).send({ serviceCenter: null });
      expect(cleared.status).toBe(200);
      expect((await NGO.findById(ngo._id)).serviceCenter?.coordinates).toBeUndefined();
      expect((await NGO.findById(ngo._id)).serviceRadiusKm).toBe(25);
    });

    it("rejects an invalid centre or radius", async () => {
      const { user } = await createNgoMember("admin");
      expect((await request(app).patch("/api/ngo/me").set(authHeader(user)).send({ serviceCenter: { latitude: 100, longitude: 0 } })).status).toBe(400);
      expect((await request(app).patch("/api/ngo/me").set(authHeader(user)).send({ serviceRadiusKm: 0 })).status).toBe(400);
    });

    it("stores a volunteer base location", async () => {
      const { user } = await createNgoMember("admin");
      const res = await request(app)
        .post("/api/volunteers")
        .set(authHeader(user))
        .send({ name: "Asha", email: `asha-${Date.now()}@example.test`, location: "Delhi", skills: ["first aid"], baseLocation: NOIDA });

      expect(res.status).toBe(201);
      expect(res.body.data.baseLocation.coordinates).toEqual([77.391, 28.5355]);
    });
  });
});
