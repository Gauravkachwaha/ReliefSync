import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import AgentProposal from "../../src/models/AgentProposal.js";
import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import { authHeader, createComplaint, createNgo, createUser } from "../support/factories.js";

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_TRIAGE_ENABLED"];

describe("super admin agent proposals", () => {
  let app;
  let superAdmin;
  let savedEnv;

  beforeEach(async () => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    process.env.AGENTS_ENABLED = "true";
    process.env.AGENT_TRIAGE_ENABLED = "true";
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  async function escalationWith(complaint) {
    return Escalation.create({
      complaintId: complaint._id,
      reason: "NO_ELIGIBLE_NGO",
      priority: "HIGH",
      message: "No eligible NGO is currently available.",
    });
  }

  async function proposalFor(escalation, complaint, overrides = {}) {
    return AgentProposal.create({
      agentRunId: new mongoose.Types.ObjectId(),
      agentName: "escalation_triage",
      escalationId: escalation._id,
      complaintId: complaint._id,
      action: "NO_ACTION",
      targetId: null,
      severity: null,
      rationale: "Route test proposal.",
      citations: [],
      confidence: 0.6,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      ...overrides,
    });
  }

  it("requires a token", async () => {
    const complaint = await createComplaint();
    const escalation = await escalationWith(complaint);

    const response = await request(app).get(`/api/super-admin/escalations/${escalation._id}/agent-proposals`);

    expect(response.status).toBe(401);
  });

  it("refuses an NGO admin", async () => {
    const complaint = await createComplaint();
    const escalation = await escalationWith(complaint);
    const ngoAdmin = await createUser({ role: "admin", ngo: await createNgo() });

    const response = await request(app)
      .get(`/api/super-admin/escalations/${escalation._id}/agent-proposals`)
      .set(authHeader(ngoAdmin));

    expect(response.status).toBe(403);
  });

  it("returns 400 for a malformed escalation id", async () => {
    const response = await request(app)
      .get("/api/super-admin/escalations/not-an-id/agent-proposals")
      .set(authHeader(superAdmin));

    expect(response.status).toBe(400);
  });

  it("lists only this escalation's proposals, with the agent flag and trace", async () => {
    const complaint = await createComplaint();
    const escalation = await escalationWith(complaint);
    const other = await escalationWith(await createComplaint());
    await proposalFor(escalation, complaint, { action: "REQUEST_CLARIFICATION" });
    await proposalFor(other, complaint, { action: "NO_ACTION" });

    const response = await request(app)
      .get(`/api/super-admin/escalations/${escalation._id}/agent-proposals`)
      .set(authHeader(superAdmin));

    expect(response.status).toBe(200);
    expect(response.body.data.agentEnabled).toBe(true);
    expect(response.body.data.proposals).toHaveLength(1);
    expect(response.body.data.proposals[0]).toMatchObject({ action: "REQUEST_CLARIFICATION", status: "PENDING" });
  });

  it("approve applies the action and returns its outcome", async () => {
    const complaint = await createComplaint({ severity: "MEDIUM", status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    const proposal = await proposalFor(escalation, complaint, { action: "RAISE_SEVERITY", severity: "HIGH" });

    const response = await request(app)
      .patch(`/api/super-admin/escalations/${escalation._id}/agent-proposals/${proposal._id}`)
      .set(authHeader(superAdmin))
      .send({ decision: "APPROVE", note: "Agreed, raising it." });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "APPROVED", actionOutcome: "APPLIED" });
    expect((await Complaint.findById(complaint._id).lean()).severity).toBe("HIGH");
  });

  it("a second decision on the same proposal is 409", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    const proposal = await proposalFor(escalation, complaint, { action: "NO_ACTION" });
    const url = `/api/super-admin/escalations/${escalation._id}/agent-proposals/${proposal._id}`;

    await request(app).patch(url).set(authHeader(superAdmin)).send({ decision: "REJECT" });
    const second = await request(app).patch(url).set(authHeader(superAdmin)).send({ decision: "APPROVE" });

    expect(second.status).toBe(409);
  });

  it("refuses a proposal that belongs to another escalation with 404", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    const other = await escalationWith(await createComplaint());
    const proposal = await proposalFor(other, complaint);

    const response = await request(app)
      .patch(`/api/super-admin/escalations/${escalation._id}/agent-proposals/${proposal._id}`)
      .set(authHeader(superAdmin))
      .send({ decision: "REJECT" });

    expect(response.status).toBe(404);
  });

  it("rejects an unknown decision with 400", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    const proposal = await proposalFor(escalation, complaint);

    const response = await request(app)
      .patch(`/api/super-admin/escalations/${escalation._id}/agent-proposals/${proposal._id}`)
      .set(authHeader(superAdmin))
      .send({ decision: "MAYBE" });

    expect(response.status).toBe(400);
  });

  it("MARK_SPAM_REVIEW approved on a HIGH case is refused at approval, not applied", async () => {
    const complaint = await createComplaint({ severity: "HIGH", status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    const proposal = await proposalFor(escalation, complaint, { action: "MARK_SPAM_REVIEW" });

    const response = await request(app)
      .patch(`/api/super-admin/escalations/${escalation._id}/agent-proposals/${proposal._id}`)
      .set(authHeader(superAdmin))
      .send({ decision: "APPROVE" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ actionOutcome: "NOT_APPLIED", actionReason: "SPAM_REVIEW_REFUSED" });
    expect((await Complaint.findById(complaint._id).lean()).status).toBe("NGOS_NOTIFIED");
  });

  it("manual re-run is 409 while a proposal is pending", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);
    await proposalFor(escalation, complaint);

    const response = await request(app)
      .post(`/api/super-admin/escalations/${escalation._id}/agent-proposals`)
      .set(authHeader(superAdmin));

    expect(response.status).toBe(409);
  });

  it("manual re-run is 503 when the triage agent is disabled", async () => {
    process.env.AGENT_TRIAGE_ENABLED = "false";
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);

    const response = await request(app)
      .post(`/api/super-admin/escalations/${escalation._id}/agent-proposals`)
      .set(authHeader(superAdmin));

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("DEPENDENCY_UNAVAILABLE");
  });

  it("manual re-run is 503 when the queue is unavailable, since BullMQ is off in tests", async () => {
    const complaint = await createComplaint({ status: "NGOS_NOTIFIED" });
    const escalation = await escalationWith(complaint);

    const response = await request(app)
      .post(`/api/super-admin/escalations/${escalation._id}/agent-proposals`)
      .set(authHeader(superAdmin));

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("DEPENDENCY_UNAVAILABLE");
  });
});
