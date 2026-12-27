import { afterEach, describe, expect, it, vi } from "vitest";

import complaintRepository from "../../src/repositories/complaintRepository.js";
import labelEventRepository from "../../src/repositories/labelEventRepository.js";
import reviewService from "../../src/services/reviewService.js";

const complaint = {
  _id: "64b000000000000000000001",
  category: "FOOD_RELIEF",
  severity: "HIGH",
  mlPredictedSeverity: "CRITICAL",
};

describe("classification correction guards", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 409 and writes no label when the classification moved on since it was read", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaint);
    vi.spyOn(complaintRepository, "updateClassificationIf").mockResolvedValue(null);
    const createLabel = vi.spyOn(labelEventRepository, "create").mockResolvedValue({});

    const error = await reviewService
      .correctClassification({ complaintId: complaint._id, reviewerId: "u1", severity: "CRITICAL" })
      .catch((err) => err);

    expect(error.statusCode ?? error.status).toBe(409);
    expect(createLabel).not.toHaveBeenCalled();
  });

  it("applies the update only against the category and severity the reviewer saw", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaint);
    const update = vi
      .spyOn(complaintRepository, "updateClassificationIf")
      .mockResolvedValue({ ...complaint, severity: "CRITICAL" });
    vi.spyOn(labelEventRepository, "create").mockResolvedValue({});

    await reviewService.correctClassification({ complaintId: complaint._id, reviewerId: "u1", severity: "CRITICAL" });

    const [, expected] = update.mock.calls[0];
    expect(expected).toEqual({ category: "FOOD_RELIEF", severity: "HIGH" });
  });

  it("rejects a severity drop without a reason before touching the database", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaint);
    const update = vi.spyOn(complaintRepository, "updateClassificationIf");

    const error = await reviewService
      .correctClassification({ complaintId: complaint._id, reviewerId: "u1", severity: "LOW", reason: "   " })
      .catch((err) => err);

    expect(error.statusCode ?? error.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("returns 404 when the complaint does not exist", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(null);

    const error = await reviewService
      .correctClassification({ complaintId: complaint._id, reviewerId: "u1", severity: "LOW", reason: "x" })
      .catch((err) => err);

    expect(error.statusCode ?? error.status).toBe(404);
  });
});
