import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import complaintService from "../../src/services/complaintService.js";
import { createComplaint, DEFAULT_TRACKING_TOKEN } from "../support/factories.js";
import { extractionResult, mockAiService, useRedisUnavailable } from "../support/fakes.js";

describe("GET /api/public/complaints/:complaintId tracking token", () => {
  let app;
  let complaint;

  beforeEach(async () => {
    app = createApp();
    complaint = await createComplaint();
  });

  it("accepts the token in the X-Tracking-Token header", async () => {
    const res = await request(app)
      .get(`/api/public/complaints/${complaint.complaintId}`)
      .set("X-Tracking-Token", DEFAULT_TRACKING_TOKEN);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("refuses the token in the query string so it stays out of URLs and logs", async () => {
    const res = await request(app).get(
      `/api/public/complaints/${complaint.complaintId}?token=${DEFAULT_TRACKING_TOKEN}`,
    );

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("does not return a tracking URL on submit", async () => {
    mockAiService({
      extractStructuredData: async () => extractionResult({ needsClarification: false }),
    });
    useRedisUnavailable();

    const result = await complaintService.createGuestComplaint({
      text: "Two people are injured near the main market and need first aid",
      locationHint: "Lucknow",
      sourceType: "TEXT",
    });

    expect(result.trackingToken).toHaveLength(64);
    expect(result).not.toHaveProperty("trackingUrl");
  });

  it("rejects a missing token with 400 and a wrong token without leaking data", async () => {
    const missing = await request(app).get(`/api/public/complaints/${complaint.complaintId}`);
    expect(missing.status).toBe(400);

    const wrong = await request(app)
      .get(`/api/public/complaints/${complaint.complaintId}`)
      .set("X-Tracking-Token", "b".repeat(64));
    expect([401, 403, 404]).toContain(wrong.status);
  });

  it("allows the header through CORS preflight", async () => {
    const res = await request(app)
      .options(`/api/public/complaints/${complaint.complaintId}`)
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "x-tracking-token");

    expect(res.headers["access-control-allow-headers"].toLowerCase()).toContain("x-tracking-token");
  });
});
