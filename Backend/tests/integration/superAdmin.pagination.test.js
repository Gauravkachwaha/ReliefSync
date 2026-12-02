import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import AgentRun from "../../src/models/AgentRun.js";
import Escalation from "../../src/models/Escalation.js";
import NotificationLog from "../../src/models/NotificationLog.js";
import { authHeader, createComplaint, createNgo, createUser } from "../support/factories.js";

describe("super admin paginated queues and audit logs", () => {
  let app;
  let superAdmin;

  beforeEach(async () => {
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
  });

  const get = (url) => request(app).get(url).set(authHeader(superAdmin));

  it("paginates the NGO verification queue", async () => {
    for (let i = 0; i < 3; i += 1) await createNgo({ verificationStatus: "PENDING" });
    await createNgo({ verificationStatus: "VERIFIED" });

    const res = await get("/api/super-admin/ngos?limit=2");

    expect(res.body.count).toBe(2);
    expect(res.body.pagination).toMatchObject({ total: 3, totalPages: 2, hasMore: true });
    expect((await get("/api/super-admin/ngos?limit=500")).status).toBe(400);
  });

  it("paginates the spam queue and escalations", async () => {
    for (let i = 0; i < 3; i += 1) await createComplaint({ status: "REVIEW_REQUIRED" });
    const complaint = await createComplaint();
    for (const reason of ["NO_ELIGIBLE_NGO", "NO_ELIGIBLE_VOLUNTEER"]) {
      await Escalation.create({ complaintId: complaint._id, reason, message: "m" });
    }

    expect((await get("/api/super-admin/spam-queue?limit=2&page=2")).body.count).toBe(1);

    const esc = await get("/api/super-admin/escalations?limit=1");
    expect(esc.body.pagination.total).toBe(2);
    expect(esc.body.data[0].complaintId.complaintId).toBe(complaint.complaintId);
  });

  describe("audit logs", () => {
    const notification = (overrides = {}) =>
      NotificationLog.create({
        type: "NGO_CASE_OFFER", channel: "CONSOLE", recipientType: "NGO", subject: "s", message: "m",
        idempotencyKey: `k-${Math.random()}`, ...overrides,
      });

    it("keeps the notifications/agentRuns shape and pages each source", async () => {
      const complaint = await createComplaint();
      for (let i = 0; i < 3; i += 1) await notification({ status: i === 0 ? "FAILED" : "SENT" });
      await AgentRun.create({ complaintId: complaint._id, agentType: "SPAM", status: "SUCCESS", decisionSummary: "ok" });

      const res = await get("/api/super-admin/audit-logs?limit=2");

      expect(res.body.data.notifications).toHaveLength(2);
      expect(res.body.data.agentRuns).toHaveLength(1);
      expect(res.body.pagination.notifications.total).toBe(3);
    });

    it("filters by source, status, complaint and date, and validates input", async () => {
      const complaint = await createComplaint();
      await notification({ status: "FAILED", complaintId: complaint._id });
      await notification({ status: "SENT" });
      await AgentRun.create({ complaintId: complaint._id, agentType: "SPAM", status: "FAILED", decisionSummary: "x" });

      const failed = await get("/api/super-admin/audit-logs?status=failed");
      expect(failed.body.data.notifications).toHaveLength(1);
      expect(failed.body.data.agentRuns).toHaveLength(1);

      const onlyAgents = await get("/api/super-admin/audit-logs?source=agentRuns");
      expect(onlyAgents.body.data.notifications).toEqual([]);

      const byComplaint = await get(`/api/super-admin/audit-logs?complaintId=${complaint._id}&source=notifications`);
      expect(byComplaint.body.data.notifications).toHaveLength(1);

      const future = await get(`/api/super-admin/audit-logs?from=${new Date(Date.now() + 86400000).toISOString()}`);
      expect(future.body.data.notifications).toEqual([]);

      expect((await get("/api/super-admin/audit-logs?status=SENT&source=agentRuns")).status).toBe(400);
      expect((await get("/api/super-admin/audit-logs?complaintId=xyz")).status).toBe(400);
      expect((await get("/api/super-admin/audit-logs?from=not-a-date")).status).toBe(400);
    });
  });
});
