import { afterEach, describe, expect, it, vi } from "vitest";

import { createToolRegistry } from "../../src/agents/toolRegistry.js";
import { TRIAGE_TOOLS } from "../../src/agents/tools/triage/triageTools.js";
import complaintRepository from "../../src/repositories/complaintRepository.js";
import ngoCaseOfferRepository from "../../src/repositories/ngoCaseOfferRepository.js";
import semanticDuplicateService from "../../src/services/semanticDuplicateService.js";
import ngoRedispatchService from "../../src/services/ngoRedispatchService.js";
import aiService from "../../src/services/aiService.js";

const COMPLAINT_ID = "65a000000000000000000010";
const OTHER_COMPLAINT_ID = "65a000000000000000000099";
const NGO_ID = "65a000000000000000000020";
const SUPER_CTX = { role: "super_admin", complaintId: COMPLAINT_ID };

const registry = createToolRegistry(TRIAGE_TOOLS);

function complaintFixture(overrides = {}) {
  return {
    _id: COMPLAINT_ID,
    category: "MEDICAL",
    severity: "HIGH",
    status: "NGOS_NOTIFIED",
    locationHint: "Near the bridge, call 9876543210",
    originalText: "Water rising at 12 Main Road, email relief@example.com for details. " + "x".repeat(400),
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("triage tools", () => {
  it("registers only read-only tools", () => {
    expect(TRIAGE_TOOLS.every((tool) => tool.readOnly === true)).toBe(true);
    expect(TRIAGE_TOOLS.every((tool) => tool.roles.join() === "super_admin")).toBe(true);
  });

  it("refuses an NGO role, even with a valid case", async () => {
    const result = await registry.execute({
      name: "get_case",
      rawArguments: "{}",
      ctx: { role: "ngo_admin", complaintId: COMPLAINT_ID },
    });

    expect(result).toEqual({ ok: false, code: "FORBIDDEN_TOOL" });
  });

  it("rejects a case id passed by the model, so tools stay on the server-side case", async () => {
    const result = await registry.execute({
      name: "get_case",
      rawArguments: JSON.stringify({ complaintId: OTHER_COMPLAINT_ID }),
      ctx: SUPER_CTX,
    });

    expect(result).toEqual({ ok: false, code: "INVALID_ARGUMENTS" });
  });

  it("get_case returns a masked, bounded excerpt and never the raw text", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaintFixture());

    const result = await registry.execute({ name: "get_case", rawArguments: "{}", ctx: SUPER_CTX });

    expect(result.ok).toBe(true);
    expect(result.content).toContain("[EMAIL]");
    expect(result.content).toContain("[PHONE]");
    expect(result.content).not.toContain("relief@example.com");
    expect(result.content).not.toContain("9876543210");
    expect(result.content).not.toContain("x".repeat(301));
  });

  it("find_eligible_ngos excludes NGOs already offered and passes the case's category rules through", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaintFixture());
    vi.spyOn(ngoCaseOfferRepository, "findByComplaintId").mockResolvedValue([
      { ngoId: NGO_ID, status: "PENDING" },
    ]);
    const ranked = vi.spyOn(ngoRedispatchService, "findRankedEligibleNgos").mockResolvedValue([
      { ngo: { _id: "65a000000000000000000030", name: "Helping Hands" }, finalScore: 72.5, distanceKm: 3.2 },
    ]);

    const result = await registry.execute({ name: "find_eligible_ngos", rawArguments: "{}", ctx: SUPER_CTX });

    expect(ranked).toHaveBeenCalledWith(expect.objectContaining({ category: "MEDICAL" }), [NGO_ID]);
    expect(result.ok).toBe(true);
    expect(JSON.parse(result.content).ngos).toEqual([
      { id: "65a000000000000000000030", name: "Helping Hands", score: 72.5, distanceKm: 3.2 },
    ]);
  });

  it("find_duplicate_candidates never reports the case as its own duplicate", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaintFixture());
    vi.spyOn(semanticDuplicateService, "checkForPossibleDuplicate").mockResolvedValue({
      semanticDuplicateStatus: "POSSIBLE_DUPLICATE",
      semanticDuplicateOfComplaintId: COMPLAINT_ID,
      semanticDuplicateScore: 0.97,
    });

    const result = await registry.execute({
      name: "find_duplicate_candidates",
      rawArguments: "{}",
      ctx: SUPER_CTX,
    });

    expect(JSON.parse(result.content)).toEqual({ found: true, status: "POSSIBLE_DUPLICATE", candidate: null });
  });

  it("search_guidelines sends a redacted query and returns chunks with ids", async () => {
    const retrieve = vi.spyOn(aiService, "retrieveGuidelines").mockResolvedValue({
      chunks: [{ id: "flood_evacuation-0", source: "Flood: when and how to evacuate", text: "Move early.", score: 0.91 }],
    });

    const result = await registry.execute({
      name: "search_guidelines",
      rawArguments: JSON.stringify({ query: "call 9876543210 about flood" }),
      ctx: SUPER_CTX,
    });

    expect(retrieve).toHaveBeenCalledWith({ query: "call [PHONE] about flood", topK: 4 });
    expect(JSON.parse(result.content).chunks[0].id).toBe("flood_evacuation-0");
  });

  it("find_similar_resolved_cases returns no citizen text", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue(complaintFixture());
    vi.spyOn(complaintRepository, "findResolvedByCategory").mockResolvedValue([
      { _id: OTHER_COMPLAINT_ID, severity: "MEDIUM", updatedAt: new Date("2026-01-01T00:00:00Z") },
    ]);

    const result = await registry.execute({
      name: "find_similar_resolved_cases",
      rawArguments: "{}",
      ctx: SUPER_CTX,
    });

    expect(result.content).not.toContain("originalText");
    expect(result.content).not.toContain("relief@example.com");
    expect(JSON.parse(result.content).cases[0].id).toBe(OTHER_COMPLAINT_ID);
  });

  it("a missing complaint in context is a tool error, not a crash", async () => {
    const result = await registry.execute({ name: "get_case", rawArguments: "{}", ctx: { role: "super_admin" } });

    expect(result).toEqual({ ok: false, code: "TOOL_ERROR" });
  });
});
