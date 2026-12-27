import { afterEach, describe, expect, it, vi } from "vitest";

import { createToolRegistry } from "../../src/agents/toolRegistry.js";
import { CLARIFICATION_TOOLS } from "../../src/agents/tools/clarification/clarificationTools.js";
import complaintRepository from "../../src/repositories/complaintRepository.js";
import ngoRepository from "../../src/repositories/ngoRepository.js";

const COMPLAINT_ID = "65a000000000000000000010";
const PUBLIC_CTX = { role: "public", complaintId: COMPLAINT_ID };
const registry = createToolRegistry(CLARIFICATION_TOOLS);

afterEach(() => vi.restoreAllMocks());

describe("clarification tools", () => {
  it("are available to the public role only", async () => {
    const result = await registry.execute({
      name: "check_required_fields",
      rawArguments: "{}",
      ctx: { role: "super_admin", complaintId: COMPLAINT_ID },
    });

    expect(result).toEqual({ ok: false, code: "FORBIDDEN_TOOL" });
  });

  it("check_required_fields reports only the field names, never the complaint text or identifiers", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue({
      _id: COMPLAINT_ID,
      originalText: "Help me, my email is a@b.co",
      guestTrackingTokenHash: "secret-hash",
      locationHint: null,
      location: null,
      requiredPeople: 0,
      category: "GENERAL_SUPPORT",
    });

    const result = await registry.execute({ name: "check_required_fields", rawArguments: "{}", ctx: PUBLIC_CTX });

    expect(result.ok).toBe(true);
    expect(JSON.parse(result.content)).toEqual({ found: true, missing: ["location", "people_count", "help_type"] });
    expect(result.content).not.toContain("a@b.co");
    expect(result.content).not.toContain("secret-hash");
  });

  it("check_required_fields reports nothing missing for a complete report", async () => {
    vi.spyOn(complaintRepository, "findById").mockResolvedValue({
      _id: COMPLAINT_ID,
      locationHint: "Hazratganj",
      requiredPeople: 4,
      category: "FOOD_RELIEF",
    });

    const result = await registry.execute({ name: "check_required_fields", rawArguments: "{}", ctx: PUBLIC_CTX });

    expect(JSON.parse(result.content).missing).toEqual([]);
  });

  it("search_service_area_localities returns matching names only, capped", async () => {
    vi.spyOn(ngoRepository, "findVerifiedServiceAreas").mockResolvedValue([
      "Hazratganj",
      "Hazrat Nagar",
      "Aliganj",
      "Gomti Nagar",
    ]);

    const result = await registry.execute({
      name: "search_service_area_localities",
      rawArguments: JSON.stringify({ query: "hazrat" }),
      ctx: PUBLIC_CTX,
    });

    expect(JSON.parse(result.content)).toEqual({ localities: ["Hazratganj", "Hazrat Nagar"] });
  });

  it("search_service_area_localities rejects a query that is too short", async () => {
    const result = await registry.execute({
      name: "search_service_area_localities",
      rawArguments: JSON.stringify({ query: "a" }),
      ctx: PUBLIC_CTX,
    });

    expect(result).toEqual({ ok: false, code: "INVALID_ARGUMENTS" });
  });
});
