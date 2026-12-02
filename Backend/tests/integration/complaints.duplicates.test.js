import { beforeEach, describe, expect, it } from "vitest";

import Complaint from "../../src/models/Complaint.js";
import complaintService from "../../src/services/complaintService.js";
import { createNgo } from "../support/factories.js";
import {
  createFailingRedis,
  createFakeRedis,
  extractionResult,
  mockAiService,
  useRedisClient,
  useRedisUnavailable,
} from "../support/fakes.js";

const submit = (text = "Two people are injured near the main market and need first aid") =>
  complaintService.createGuestComplaint({
    text,
    locationHint: "Lucknow",
    sourceType: "TEXT",
  });

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("exact duplicate submissions", () => {
  beforeEach(async () => {
    // A slow AI service (the realistic case) is what makes the race window wide.
    mockAiService({
      predictSpamInShadowMode: async () => {
        await delay(60);
        throw new Error("spam model offline");
      },
      createSemanticEmbedding: async () => {
        await delay(60);
        throw new Error("embedding model offline");
      },
      extractStructuredData: async () => extractionResult(),
    });

    await createNgo();
  });

  const statuses = async () => (await Complaint.find().sort({ createdAt: 1 })).map((c) => c.status);

  describe("with redis available", () => {
    beforeEach(() => {
      useRedisClient(createFakeRedis());
    });

    it("marks a later identical submission as a duplicate of the first", async () => {
      const first = await submit();
      const second = await submit();

      expect(first.status).not.toBe("DUPLICATE");
      expect(second.status).toBe("DUPLICATE");

      const stored = await Complaint.findOne({ complaintId: second.complaintId });
      const original = await Complaint.findOne({ complaintId: first.complaintId });
      expect(String(stored.duplicateOfComplaintId)).toBe(String(original._id));
    });

    it("treats identical submissions that arrive at the same instant as one case", async () => {
      const results = await Promise.all([submit(), submit(), submit()]);

      const duplicates = results.filter((result) => result.status === "DUPLICATE");
      expect(duplicates).toHaveLength(2);
      expect(await Complaint.countDocuments({ status: { $ne: "DUPLICATE" } })).toBe(1);
    });

    it("does not treat different texts as duplicates", async () => {
      await submit("A building collapsed on the south road and people are trapped inside");
      const other = await submit("Family without drinking water for two days in the flooded colony");

      expect(other.status).not.toBe("DUPLICATE");
      expect((await statuses()).filter((status) => status === "DUPLICATE")).toHaveLength(0);
    });
  });

  describe("with redis unavailable", () => {
    it("falls back to the database check for sequential duplicates", async () => {
      useRedisUnavailable();

      const first = await submit();
      const second = await submit();

      expect(first.status).not.toBe("DUPLICATE");
      expect(second.status).toBe("DUPLICATE");
    });

    it("still accepts submissions when redis errors mid-request", async () => {
      useRedisClient(createFailingRedis());

      const result = await submit();

      expect(result.complaintId).toMatch(/^RS-/);
      expect(result.status).not.toBe("BLOCKED");
    });
  });
});

describe("abandoned duplicate claim", () => {
  it("takes over a claim whose owner never wrote a complaint", async () => {
    process.env.FINGERPRINT_CLAIM_WAIT_MS = "250";
    process.env.FINGERPRINT_CLAIM_POLL_INTERVAL_MS = "50";

    try {
      mockAiService({ extractStructuredData: async () => extractionResult() });
      const redis = createFakeRedis();
      useRedisClient(redis);
      await createNgo();

      // Simulate a crashed winner: the claim exists but no complaint does.
      const text = "Two people are injured near the main market and need first aid";
      const fingerprint = (await import("../../src/services/spamService.js")).default.createContentFingerprint(
        text,
        "Lucknow",
      );
      const fingerprintClaimService = (await import("../../src/services/fingerprintClaimService.js")).default;
      redis.store.set(fingerprintClaimService.buildKey(fingerprint), "RS-GHOST");

      const result = await submit(text);

      expect(result.status).not.toBe("DUPLICATE");
      expect(await Complaint.countDocuments()).toBe(1);
      expect(redis.store.get(fingerprintClaimService.buildKey(fingerprint))).toBe(result.complaintId);
    } finally {
      delete process.env.FINGERPRINT_CLAIM_WAIT_MS;
      delete process.env.FINGERPRINT_CLAIM_POLL_INTERVAL_MS;
    }
  });
});
