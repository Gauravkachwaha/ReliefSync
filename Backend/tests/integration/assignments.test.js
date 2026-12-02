import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import { authHeader, createComplaint, createNgoMember, createVolunteer } from "../support/factories.js";

describe("PUT /api/assignments/:id/status", () => {
  let app;
  let admin;
  let assignment;

  beforeAll(() => {
    app = createApp();
  });

  beforeEach(async () => {
    let ngo;
    ({ ngo, user: admin } = await createNgoMember("admin"));
    const volunteer = await createVolunteer({ ngo });
    const complaint = await createComplaint({ acceptedNgoId: ngo._id, status: "FULLY_ASSIGNED" });
    assignment = await Assignment.create({
      complaintId: complaint._id,
      volunteerId: volunteer._id,
      ngoId: ngo._id,
      assignedBy: admin._id,
      status: "assigned",
    });
  });

  it("updates the status of the NGO's own assignment", async () => {
    const res = await request(app)
      .put(`/api/assignments/${assignment._id}/status`)
      .set(authHeader(admin))
      .send({ status: "travelling", notes: "Team on the way" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("travelling");
  });

  it("rejects statuses outside the allowed set", async () => {
    const res = await request(app)
      .put(`/api/assignments/${assignment._id}/status`)
      .set(authHeader(admin))
      .send({ status: "teleported" });

    expect(res.status).toBe(400);
    expect((await Assignment.findById(assignment._id)).status).toBe("assigned");
  });

  it("does not let the NGO mark an assignment completed", async () => {
    const res = await request(app)
      .put(`/api/assignments/${assignment._id}/status`)
      .set(authHeader(admin))
      .send({ status: "completed" });

    expect(res.status).toBe(400);
  });
});
