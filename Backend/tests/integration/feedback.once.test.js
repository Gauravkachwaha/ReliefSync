import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Complaint from "../../src/models/Complaint.js";
import { createComplaint, DEFAULT_TRACKING_TOKEN } from "../support/factories.js";

describe("citizen feedback is accepted once", () => {
  let app;

  beforeAll(() => {
    app = createApp();
  });

  const submit = (complaintId, body) =>
    request(app).post(`/api/public/complaints/${complaintId}/feedback`).send(body);

  it("returns 409 when feedback is submitted a second time and keeps the first rating", async () => {
    const complaint = await createComplaint({ status: "RESOLVED" });

    const first = await submit(complaint.complaintId, {
      token: DEFAULT_TRACKING_TOKEN,
      rating: 4,
      comments: "Quick help",
    });
    expect(first.status).toBe(200);

    const second = await submit(complaint.complaintId, {
      token: DEFAULT_TRACKING_TOKEN,
      rating: 1,
      comments: "Changed my mind",
    });
    expect(second.status).toBe(409);

    const stored = await Complaint.findById(complaint._id);
    expect(stored.feedback.rating).toBe(4);
    expect(stored.feedback.comments).toBe("Quick help");
  });

  it("accepts only one of two simultaneous submissions", async () => {
    const complaint = await createComplaint({ status: "RESOLVED" });

    const responses = await Promise.all([
      submit(complaint.complaintId, { token: DEFAULT_TRACKING_TOKEN, rating: 5 }),
      submit(complaint.complaintId, { token: DEFAULT_TRACKING_TOKEN, rating: 2 }),
    ]);

    expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});
