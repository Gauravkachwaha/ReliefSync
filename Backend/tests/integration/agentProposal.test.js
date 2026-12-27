import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import AgentProposal from "../../src/models/AgentProposal.js";
import agentProposalRepository from "../../src/repositories/agentProposalRepository.js";
import agentProposalService from "../../src/services/agentProposalService.js";
import { createNgo } from "../support/factories.js";

const FUTURE = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

function proposalData(overrides = {}) {
  return {
    agentRunId: new mongoose.Types.ObjectId(),
    agentName: "escalation_triage",
    escalationId: new mongoose.Types.ObjectId(),
    action: "NEEDS_HUMAN",
    targetId: null,
    rationale: "No eligible NGO has capacity.",
    citations: ["escalation:1"],
    confidence: 0.4,
    expiresAt: FUTURE(),
    ...overrides,
  };
}

const reviewer = () => new mongoose.Types.ObjectId();

describe("AgentProposal approval", () => {
  it("creates at most one pending proposal per escalation", async () => {
    const data = proposalData();

    const first = await agentProposalRepository.createIfNoPending(data);
    const second = await agentProposalRepository.createIfNoPending({ ...data, agentRunId: new mongoose.Types.ObjectId() });

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it("lets exactly one of two concurrent approvals win", async () => {
    const proposal = await AgentProposal.create(proposalData());

    const results = await Promise.allSettled([
      agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() }),
      agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.status).toBe(409);
  });

  it("records who approved and when, and blocks a later reject", async () => {
    const proposal = await AgentProposal.create(proposalData());
    const admin = reviewer();

    const approved = await agentProposalService.approve({ proposalId: proposal._id, reviewerId: admin, reviewNote: "ok" });

    expect(approved.status).toBe("APPROVED");
    expect(String(approved.reviewedBy)).toBe(String(admin));
    expect(approved.reviewedAt).toBeInstanceOf(Date);

    await expect(
      agentProposalService.reject({ proposalId: proposal._id, reviewerId: reviewer() }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("rejects a proposal and blocks a later approval", async () => {
    const proposal = await AgentProposal.create(proposalData());

    const rejected = await agentProposalService.reject({ proposalId: proposal._id, reviewerId: reviewer(), reviewNote: "no" });

    expect(rejected.status).toBe("REJECTED");
    await expect(
      agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("will not approve an expired proposal", async () => {
    const proposal = await AgentProposal.create(proposalData({ expiresAt: new Date(Date.now() - 1000) }));

    await expect(
      agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() }),
    ).rejects.toMatchObject({ status: 409 });

    const unchanged = await AgentProposal.findById(proposal._id).lean();
    expect(unchanged.status).toBe("PENDING");
  });

  it("refuses to approve a routing proposal whose NGO is no longer VERIFIED, and keeps it pending", async () => {
    const ngo = await createNgo({ verificationStatus: "REJECTED" });
    const proposal = await AgentProposal.create(
      proposalData({ action: "ASSIGN_NGO", targetId: ngo._id }),
    );

    await expect(
      agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() }),
    ).rejects.toMatchObject({ status: 409 });

    const unchanged = await AgentProposal.findById(proposal._id).lean();
    expect(unchanged.status).toBe("PENDING");
  });

  it("approves a routing proposal whose NGO is VERIFIED", async () => {
    const ngo = await createNgo({ verificationStatus: "VERIFIED" });
    const proposal = await AgentProposal.create(proposalData({ action: "ASSIGN_NGO", targetId: ngo._id }));

    const approved = await agentProposalService.approve({ proposalId: proposal._id, reviewerId: reviewer() });

    expect(approved.status).toBe("APPROVED");
  });

  it("returns 404 for an unknown proposal", async () => {
    await expect(
      agentProposalService.approve({ proposalId: new mongoose.Types.ObjectId(), reviewerId: reviewer() }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
