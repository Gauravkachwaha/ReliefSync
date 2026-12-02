import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Volunteer from "../../src/models/Volunteer.js";
import { authHeader, createNgoMember, createVolunteer, createVolunteerWithAccount } from "../support/factories.js";

const validVolunteer = {
  name: "Ravi Kumar",
  email: "Ravi@Example.org",
  location: "Lucknow",
  skills: ["first aid"],
};

describe("volunteer, offer and assignment validation", () => {
  let app;
  let ngo;
  let admin;

  beforeEach(async () => {
    app = createApp();
    ({ ngo, user: admin } = await createNgoMember("admin"));
  });

  const asAdmin = (method, url) => request(app)[method](url).set(authHeader(admin));

  it("creates a volunteer, lower-casing the email and ignoring server-controlled fields", async () => {
    const res = await asAdmin("post", "/api/volunteers").send({
      ...validVolunteer,
      reliabilityScore: 100,
      verificationStatus: "SUSPENDED",
      ngoId: "a".repeat(24),
    });

    expect(res.status).toBe(201);
    const saved = await Volunteer.findOne({ email: "ravi@example.org" });
    expect(saved.reliabilityScore).toBe(50);
    expect(saved.verificationStatus).toBe("VERIFIED");
    expect(String(saved.ngoId)).toBe(String(ngo._id));
  });

  it.each([
    [{ name: "" }, "name is required"],
    [{ email: "nope" }, "Enter a valid email address"],
    [{ skills: [] }, "Provide at least one volunteer skill"],
    [{ skills: [{ $ne: 1 }] }, "skills item must be a string"],
    [{ maxActiveAssignments: 99 }, "maxActiveAssignments must be an integer from 1 to 20"],
    [{ location: { $gt: "" } }, "location must be a string"],
  ])("rejects volunteer %j", async (override, message) => {
    const res = await asAdmin("post", "/api/volunteers").send({ ...validVolunteer, ...override });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(message);
    expect(await Volunteer.countDocuments()).toBe(0);
  });

  it("rejects bad update fields, ids and empty updates", async () => {
    const volunteer = await createVolunteer({ ngo });

    const empty = await asAdmin("put", `/api/volunteers/${volunteer._id}`).send({});
    expect(empty.body.message).toBe("Provide at least one valid volunteer field to update");

    const badAvailability = await asAdmin("put", `/api/volunteers/${volunteer._id}`).send({ availability: "sleeping" });
    expect(badAvailability.status).toBe(400);

    const badId = await asAdmin("get", "/api/volunteers/not-an-id");
    expect(badId.status).toBe(400);
    expect(badId.body.code).toBe("INVALID_ID");
  });

  it("answers the wrong role with 403 before validating the body", async () => {
    const { user: coordinator } = await createNgoMember("coordinator");
    const res = await request(app).post("/api/volunteers").set(authHeader(coordinator)).send({});

    expect(res.status).toBe(403);
  });

  it("validates volunteer availability, offer filters and progress updates", async () => {
    const { user } = await createVolunteerWithAccount(ngo);

    const availability = await request(app)
      .patch("/api/volunteers/me/availability")
      .set(authHeader(user))
      .send({ availability: "never" });
    expect(availability.status).toBe(400);

    const status = await request(app).get("/api/volunteer-offers/me?status=NOPE").set(authHeader(user));
    expect(status.status).toBe(400);

    const progress = await request(app)
      .patch(`/api/volunteer-assignments/${"b".repeat(24)}/progress`)
      .set(authHeader(user))
      .send({ status: "flying", message: "m".repeat(501) });
    expect(progress.status).toBe(400);
    expect(progress.body.errors.map((e) => e.path)).toContain("status");

    const badAssignmentId = await request(app)
      .patch("/api/volunteer-assignments/xyz/progress")
      .set(authHeader(user))
      .send({ status: "in_progress" });
    expect(badAssignmentId.body.code).toBe("INVALID_ID");
  });

  it("validates assignment creation and status changes", async () => {
    const missing = await asAdmin("post", "/api/assignments").send({ needId: "a".repeat(24) });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toBe("needId and volunteerId are required");

    const badStatus = await asAdmin("put", `/api/assignments/${"c".repeat(24)}/status`).send({ status: "flying" });
    expect(badStatus.status).toBe(400);

    const badId = await asAdmin("put", "/api/assignments/xyz/status").send({ status: "assigned" });
    expect(badId.body.code).toBe("INVALID_ID");
  });
});
