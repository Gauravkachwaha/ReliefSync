import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Complaint from "../../src/models/Complaint.js";
import LabelEvent from "../../src/models/LabelEvent.js";
import { authHeader, createComplaint, createNgo, createUser } from "../support/factories.js";

describe("human review decisions are recorded as labels", () => {
  let app;
  let superAdmin;

  beforeEach(async () => {
    app = createApp();
    superAdmin = await createUser({ role: "super_admin" });
    await LabelEvent.deleteMany({});
  });

  const correct = (complaintId, body, user = superAdmin) =>
    request(app)
      .patch(`/api/super-admin/complaints/${complaintId}/classification`)
      .set(authHeader(user))
      .send(body);

  const classifiedComplaint = (overrides = {}) =>
    createComplaint({
      status: "NGOS_NOTIFIED",
      category: "FOOD_RELIEF",
      severity: "HIGH",
      finalCategorySource: "RULE",
      finalSeveritySource: "RULE",
      mlPredictedCategory: "SHELTER_SUPPORT",
      mlCategoryConfidence: 0.71,
      mlPredictedSeverity: "CRITICAL",
      mlSeverityConfidence: 0.66,
      mlClassifierModelName: "openai:gpt-4o-mini",
      ...overrides,
    });

  describe("spam review", () => {
    it("writes a spam label with the rule and model predictions and the reviewer's decision", async () => {
      const complaint = await createComplaint({
        status: "REVIEW_REQUIRED",
        finalSpamDecision: "HOLD_FOR_REVIEW",
        ruleSpamDecision: "HOLD_FOR_REVIEW",
        mlSpamClassification: "SPAM",
        mlSpamProbability: 0.93,
        mlSpamModelName: "bert-tiny",
      });

      const res = await request(app)
        .patch(`/api/super-admin/spam-queue/${complaint._id}/decision`)
        .set(authHeader(superAdmin))
        .send({ decision: "ALLOW" });

      expect(res.status).toBe(200);
      const labels = await LabelEvent.find({ complaintId: complaint._id }).lean();
      expect(labels).toHaveLength(1);
      expect(labels[0]).toMatchObject({
        task: "spam",
        humanLabel: "ALLOW",
        source: "SPAM_REVIEW",
        predicted: { rules: "HOLD_FOR_REVIEW", ml: "SPAM", mlConfidence: 0.93, mlModel: "bert-tiny" },
      });
      expect(String(labels[0].reviewerId)).toBe(String(superAdmin._id));
    });
  });

  describe("classification correction", () => {
    it("changes category and severity, marks them manual, and records one label per change", async () => {
      const complaint = await classifiedComplaint();

      const res = await correct(complaint._id, { category: "MEDICAL_SUPPORT", severity: "CRITICAL" });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        category: "MEDICAL_SUPPORT",
        severity: "CRITICAL",
        finalCategorySource: "MANUAL",
        finalSeveritySource: "MANUAL",
      });

      const labels = await LabelEvent.find({ complaintId: complaint._id }).sort({ task: 1 }).lean();
      expect(labels.map((l) => [l.task, l.previousLabel, l.humanLabel])).toEqual([
        ["category", "FOOD_RELIEF", "MEDICAL_SUPPORT"],
        ["severity", "HIGH", "CRITICAL"],
      ]);
      expect(labels[0].predicted).toMatchObject({ rules: "FOOD_RELIEF", ml: "SHELTER_SUPPORT", mlConfidence: 0.71, mlModel: "openai:gpt-4o-mini" });
      expect(labels.every((l) => l.source === "CLASSIFICATION_CORRECTION")).toBe(true);
    });

    it("keeps the shadow-model audit fields exactly as the models said", async () => {
      const complaint = await classifiedComplaint();

      await correct(complaint._id, { severity: "LOW", reason: "Reporter confirmed it is a minor leak" });

      const stored = await Complaint.findById(complaint._id).lean();
      expect(stored.mlPredictedSeverity).toBe("CRITICAL");
      expect(stored.mlSeverityConfidence).toBe(0.66);
      expect(stored.mlPredictedCategory).toBe("SHELTER_SUPPORT");
      expect(String(stored.classificationReviewedBy)).toBe(String(superAdmin._id));
      expect(stored.classificationReviewedAt).toBeInstanceOf(Date);
    });

    it("refuses to lower severity without a written reason and changes nothing", async () => {
      const complaint = await classifiedComplaint();

      const res = await correct(complaint._id, { severity: "LOW" });

      expect(res.status).toBe(400);
      expect(res.body.errors[0].path).toBe("reason");
      const stored = await Complaint.findById(complaint._id).lean();
      expect(stored.severity).toBe("HIGH");
      expect(await LabelEvent.countDocuments({ complaintId: complaint._id })).toBe(0);
    });

    it("stores the reason when severity is lowered", async () => {
      const complaint = await classifiedComplaint();

      const res = await correct(complaint._id, { severity: "LOW", reason: "  Not life threatening, confirmed by phone  " });

      expect(res.status).toBe(200);
      const stored = await Complaint.findById(complaint._id).lean();
      expect(stored.severity).toBe("LOW");
      expect(stored.severityOverrideReason).toBe("Not life threatening, confirmed by phone");
      const [label] = await LabelEvent.find({ complaintId: complaint._id, task: "severity" }).lean();
      expect(label.reason).toBe("Not life threatening, confirmed by phone");
    });

    it("does not need a reason to raise severity", async () => {
      const complaint = await classifiedComplaint({ severity: "MEDIUM" });

      const res = await correct(complaint._id, { severity: "CRITICAL" });

      expect(res.status).toBe(200);
      const stored = await Complaint.findById(complaint._id).lean();
      expect(stored.severityOverrideReason).toBeNull();
    });

    it("can change only the category", async () => {
      const complaint = await classifiedComplaint();

      const res = await correct(complaint._id, { category: "SHELTER_SUPPORT" });

      expect(res.status).toBe(200);
      expect(res.body.data.severity).toBe("HIGH");
      expect(res.body.data.finalSeveritySource).toBe("RULE");
    });

    it("rejects a request that changes nothing", async () => {
      const complaint = await classifiedComplaint();

      const res = await correct(complaint._id, { severity: "HIGH" });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/already has these values/);
    });

    it("rejects an empty body and unknown values", async () => {
      const complaint = await classifiedComplaint();

      expect((await correct(complaint._id, {})).status).toBe(400);
      expect((await correct(complaint._id, { category: "WEATHER" })).status).toBe(400);
      expect((await correct(complaint._id, { severity: "URGENT" })).status).toBe(400);
    });

    it("returns 404 for an unknown complaint", async () => {
      const res = await correct("64b000000000000000000099", { severity: "LOW", reason: "x" });

      expect(res.status).toBe(404);
    });

    it("returns 400 for a malformed complaint id", async () => {
      const res = await correct("not-an-id", { severity: "LOW", reason: "x" });

      expect(res.status).toBe(400);
    });

    it("returns 401 without a token", async () => {
      const complaint = await classifiedComplaint();

      const res = await request(app)
        .patch(`/api/super-admin/complaints/${complaint._id}/classification`)
        .send({ severity: "CRITICAL" });

      expect(res.status).toBe(401);
    });

    it("returns 403 to an NGO admin", async () => {
      const complaint = await classifiedComplaint();
      const ngoAdmin = await createUser({ role: "admin", ngo: await createNgo() });

      const res = await correct(complaint._id, { severity: "CRITICAL" }, ngoAdmin);

      expect(res.status).toBe(403);
      const stored = await Complaint.findById(complaint._id).lean();
      expect(stored.severity).toBe("HIGH");
    });
  });
});
