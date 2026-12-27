import { describe, expect, it } from "vitest";

import { serializeToolResult, MAX_TOOL_RESULT_CHARS } from "../../src/agents/toolResultSerializer.js";

const ID = "65a000000000000000000030";

describe("serializeToolResult", () => {
  it("keeps exact ObjectId strings so the model can quote them for grounding", () => {
    const json = serializeToolResult({ ngos: [{ id: ID, name: "Helping Hands" }] });

    expect(json).toContain(ID);
    expect(json).not.toContain("[ID]");
  });

  it("still redacts digit runs that are not whole ObjectIds", () => {
    const json = serializeToolResult({ note: "call 9876543210 or mail a@b.co" });

    expect(json).toContain("[PHONE]");
    expect(json).toContain("[EMAIL]");
  });

  it("truncates oversized results instead of sending them", () => {
    const json = serializeToolResult({ text: "x".repeat(MAX_TOOL_RESULT_CHARS + 1) });

    expect(JSON.parse(json)).toEqual({ truncated: true });
  });
});
