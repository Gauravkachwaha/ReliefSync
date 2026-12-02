import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { createComplaint, DEFAULT_TRACKING_TOKEN } from "../support/factories.js";

describe("public complaint input validation", () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it.each([
    [{ text: "abc" }, "Complaint text must contain at least 5 characters"],
    [{ text: "x".repeat(5001) }, "Complaint text cannot exceed 5000 characters"],
    [{ text: { $ne: "" } }, "Complaint text must be text"],
    [{ text: "valid text here", locationHint: "y".repeat(301) }, "locationHint must be at most 300 characters"],
    [{ text: "valid text here", sourceType: "FAX" }, "Invalid sourceType"],
  ])("rejects %j", async (body, message) => {
    const res = await request(app).post("/api/public/complaints").send(body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.message).toBe(message);
  });

  it("rejects a malformed complaint id before any lookup", async () => {
    const res = await request(app)
      .get("/api/public/complaints/%7B%22%24ne%22%3Anull%7D")
      .set("X-Tracking-Token", DEFAULT_TRACKING_TOKEN);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_ID");
  });

  it("validates feedback rating and token", async () => {
    const complaint = await createComplaint({ status: "RESOLVED" });
    const url = `/api/public/complaints/${complaint.complaintId}/feedback`;

    const badRating = await request(app).post(url).send({ token: DEFAULT_TRACKING_TOKEN, rating: 9 });
    expect(badRating.status).toBe(400);
    expect(badRating.body.message).toBe("Rating must be an integer between 1 and 5");

    const noToken = await request(app).post(url).send({ rating: 5 });
    expect(noToken.status).toBe(400);
    expect(noToken.body.message).toBe("A valid private tracking token is required");

    const ok = await request(app).post(url).send({ token: DEFAULT_TRACKING_TOKEN, rating: "4", comments: " great " });
    expect(ok.status).toBe(200);
    expect(ok.body.data.feedback).toMatchObject({ rating: 4, comments: "great" });
  });

  it("returns 401 for a wrong feedback token and 404 for an unknown complaint", async () => {
    const complaint = await createComplaint({ status: "RESOLVED" });

    const wrong = await request(app)
      .post(`/api/public/complaints/${complaint.complaintId}/feedback`)
      .send({ token: "b".repeat(64), rating: 5 });
    expect(wrong.status).toBe(401);

    const unknown = await request(app)
      .post("/api/public/complaints/RS-DOESNOTEXIST/feedback")
      .send({ token: DEFAULT_TRACKING_TOKEN, rating: 5 });
    expect(unknown.status).toBe(404);
  });

  it("validates clarification text", async () => {
    const complaint = await createComplaint();
    const res = await request(app)
      .post(`/api/public/complaints/${complaint.complaintId}/clarify`)
      .send({ token: DEFAULT_TRACKING_TOKEN, additionalText: "no" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("additionalText must contain at least 3 characters");
  });
});
