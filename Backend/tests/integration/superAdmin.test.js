import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Complaint from "../../src/models/Complaint.js";
import Escalation from "../../src/models/Escalation.js";
import NGO from "../../src/models/NGO.js";
import { authHeader, createComplaint, createNgo, createUser } from "../support/factories.js";

describe("super admin routes", () => {
  let app;
  let superAdmin;

  beforeEach(async () => {
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
  });

  const call = (method, url) => request(app)[method](url).set(authHeader(superAdmin));

  describe("NGO verification", () => {
    it("approves a pending NGO and rejects invalid decisions, filters and ids", async () => {
      const ngo = await createNgo({ verificationStatus: "PENDING" });

      const invalid = await call("patch", `/api/super-admin/ngos/${ngo._id}/verification`).send({
        verificationStatus: "PENDING",
      });
      expect(invalid.status).toBe(400);
      expect(invalid.body.message).toBe("verificationStatus must be VERIFIED or REJECTED");

      const ok = await call("patch", `/api/super-admin/ngos/${ngo._id}/verification`).send({
        verificationStatus: "verified",
      });
      expect(ok.status).toBe(200);
      expect((await NGO.findById(ngo._id)).verificationStatus).toBe("VERIFIED");

      expect((await call("get", "/api/super-admin/ngos?status=BOGUS")).status).toBe(400);
      expect((await call("patch", "/api/super-admin/ngos/xyz/verification").send({})).body.code).toBe("INVALID_ID");

      const missing = await call("patch", `/api/super-admin/ngos/${"e".repeat(24)}/verification`).send({
        verificationStatus: "REJECTED",
      });
      expect(missing.status).toBe(404);
    });
  });

  describe("spam review decisions", () => {
    const decide = (complaint, decision) =>
      call("patch", `/api/super-admin/spam-queue/${complaint._id}/decision`).send({ decision });

    it("blocks a complaint that is awaiting review", async () => {
      const complaint = await createComplaint({ status: "REVIEW_REQUIRED", finalSpamDecision: "HOLD_FOR_REVIEW" });

      const res = await decide(complaint, "BLOCK");

      expect(res.status).toBe(200);
      const saved = await Complaint.findById(complaint._id);
      expect(saved.status).toBe("BLOCKED");
      expect(saved.finalSpamDecision).toBe("BLOCK");
    });

    it("refuses to reset a complaint that is not awaiting review", async () => {
      const complaint = await createComplaint({ status: "RESOLVED" });

      const res = await decide(complaint, "ALLOW");

      expect(res.status).toBe(409);
      expect((await Complaint.findById(complaint._id)).status).toBe("RESOLVED");
    });

    it("lets only one of two simultaneous decisions win", async () => {
      const complaint = await createComplaint({ status: "REVIEW_REQUIRED", finalSpamDecision: "HOLD_FOR_REVIEW" });

      const results = await Promise.all([decide(complaint, "BLOCK"), decide(complaint, "BLOCK")]);

      expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    });

    it("validates the decision, id and unknown complaints", async () => {
      const complaint = await createComplaint({ status: "REVIEW_REQUIRED" });

      expect((await decide(complaint, "MAYBE")).status).toBe(400);
      expect((await call("patch", "/api/super-admin/spam-queue/xyz/decision").send({ decision: "ALLOW" })).body.code).toBe(
        "INVALID_ID",
      );
      expect(
        (await call("patch", `/api/super-admin/spam-queue/${"f".repeat(24)}/decision`).send({ decision: "BLOCK" })).status,
      ).toBe(404);
    });
  });

  describe("escalations", () => {
    it("resolves an open escalation once and answers 409 afterwards", async () => {
      const complaint = await createComplaint();
      const escalation = await Escalation.create({
        complaintId: complaint._id,
        reason: "NO_ELIGIBLE_NGO",
        message: "No NGO accepted",
      });
      const url = `/api/super-admin/escalations/${escalation._id}/resolve`;

      const first = await call("patch", url).send({ resolvedNote: "  Called the NGO  " });
      expect(first.status).toBe(200);
      const saved = await Escalation.findById(escalation._id);
      expect(saved.status).toBe("RESOLVED");
      expect(saved.isActive).toBe(false);
      expect(saved.resolvedNote).toBe("Called the NGO");

      const second = await call("patch", url).send({});
      expect(second.status).toBe(409);
    });

    it("validates the status filter, note length and unknown escalations", async () => {
      expect((await call("get", "/api/super-admin/escalations?status=NOPE")).status).toBe(400);
      expect(
        (await call("patch", `/api/super-admin/escalations/${"a".repeat(24)}/resolve`).send({ resolvedNote: "n".repeat(501) }))
          .status,
      ).toBe(400);
      expect((await call("patch", `/api/super-admin/escalations/${"a".repeat(24)}/resolve`).send({})).status).toBe(404);
    });
  });
});
