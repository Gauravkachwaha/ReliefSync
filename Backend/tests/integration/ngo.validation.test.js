import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import NGO from "../../src/models/NGO.js";
import { authHeader, createNgoMember } from "../support/factories.js";

describe("NGO profile and case-offer validation", () => {
  let app;
  let ngo;
  let admin;

  beforeEach(async () => {
    app = createApp();
    ({ ngo, user: admin } = await createNgoMember("admin"));
  });

  const patchProfile = (body) => request(app).patch("/api/ngo/me").set(authHeader(admin)).send(body);

  it.each([
    [{}, "Provide at least one valid profile field to update"],
    [{ supportedCategories: ["NOT_A_CATEGORY"] }, "Unsupported category"],
    [{ supportedCategories: "FOOD_RELIEF" }, "supportedCategories must be an array with at most 20 values"],
    [{ serviceAreas: ["x".repeat(121)] }, "Each service area must contain at most 120 characters"],
    [{ responseSlaMinutes: 4 }, "responseSlaMinutes must be an integer from 5 to 1440"],
    [{ capacityConfig: { maxConcurrentCases: 501 } }, "capacityConfig.maxConcurrentCases must be an integer from 1 to 500"],
    [{ capacityConfig: { autoDispatchEnabled: "yes" } }, "capacityConfig.autoDispatchEnabled must be true or false"],
    [{ capacityConfig: [] }, "capacityConfig must be an object"],
  ])("rejects %j with 400", async (body, message) => {
    const res = await patchProfile(body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.message).toBe(message);
  });

  it("normalises and saves a valid profile update", async () => {
    const res = await patchProfile({
      supportedCategories: [" food_relief ", "FOOD_RELIEF", "medical_support"],
      serviceAreas: [" Lucknow ", "Lucknow", ""],
      responseSlaMinutes: "30",
      capacityConfig: { maxConcurrentCases: 12, autoDispatchEnabled: true },
      verificationStatus: "VERIFIED",
    });

    expect(res.status).toBe(200);
    const saved = await NGO.findById(ngo._id);
    expect(saved.supportedCategories).toEqual(["FOOD_RELIEF", "MEDICAL_SUPPORT"]);
    expect(saved.serviceAreas).toEqual(["Lucknow"]);
    expect(saved.responseSlaMinutes).toBe(30);
    expect(saved.capacityConfig.maxConcurrentCases).toBe(12);
    expect(saved.capacityConfig.autoDispatchEnabled).toBe(true);
  });

  it("rejects an unknown offer status filter and a malformed offer id", async () => {
    const status = await request(app).get("/api/ngo/case-offers?status=BOGUS").set(authHeader(admin));
    expect(status.status).toBe(400);

    const id = await request(app)
      .patch("/api/ngo/case-offers/not-an-id/respond")
      .set(authHeader(admin))
      .send({ decision: "ACCEPT" });
    expect(id.status).toBe(400);
    expect(id.body.code).toBe("INVALID_ID");
  });

  it("rejects an invalid decision", async () => {
    const res = await request(app)
      .patch(`/api/ngo/case-offers/${"a".repeat(24)}/respond`)
      .set(authHeader(admin))
      .send({ decision: "MAYBE" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("decision must be ACCEPT or REJECT");
  });

  it("still gives other roles 403 before validating the body", async () => {
    const { user: coordinator } = await createNgoMember("coordinator");
    const res = await request(app).patch("/api/ngo/me").set(authHeader(coordinator)).send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });
});
