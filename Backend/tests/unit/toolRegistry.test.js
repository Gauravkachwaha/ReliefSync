import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createToolRegistry, defaultToolRegistry } from "../../src/agents/toolRegistry.js";
import { serializeToolResult, MAX_TOOL_RESULT_CHARS } from "../../src/agents/toolResultSerializer.js";

const ADMIN = { role: "super_admin", ngoId: null };
const NGO = { role: "ngo_admin", ngoId: "65a000000000000000000001" };

function fakeRegistry(handler = async () => ({ ok: true })) {
  return createToolRegistry([
    {
      name: "echo",
      description: "Echo the id",
      roles: ["super_admin"],
      readOnly: true,
      args: z.strictObject({ id: z.string().max(20) }),
      handler,
    },
  ]);
}

describe("tool registry", () => {
  it("refuses to register a tool that is not marked read-only", () => {
    expect(() =>
      createToolRegistry([{ name: "write_thing", roles: ["super_admin"], readOnly: false, args: z.object({}), handler: vi.fn() }]),
    ).toThrow(/read-only/);
  });

  it("returns an unknown-tool code and never calls a handler for a name it does not hold", async () => {
    const handler = vi.fn();
    const result = await fakeRegistry(handler).execute({ name: "drop_table", rawArguments: "{}", ctx: ADMIN });

    expect(result).toEqual({ ok: false, code: "UNKNOWN_TOOL" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("checks the role before it parses arguments", async () => {
    const handler = vi.fn();
    const result = await fakeRegistry(handler).execute({ name: "echo", rawArguments: "not json", ctx: NGO });

    expect(result).toEqual({ ok: false, code: "FORBIDDEN_TOOL" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects arguments that are not JSON or fail the strict schema", async () => {
    const handler = vi.fn();
    const registry = fakeRegistry(handler);

    expect(await registry.execute({ name: "echo", rawArguments: "{oops", ctx: ADMIN })).toEqual({
      ok: false,
      code: "INVALID_ARGUMENTS",
    });
    expect(await registry.execute({ name: "echo", rawArguments: JSON.stringify({ id: "a", ngoId: "x" }), ctx: ADMIN })).toEqual({
      ok: false,
      code: "INVALID_ARGUMENTS",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes tenancy from the server-side ctx and never from model arguments", async () => {
    const seen = [];
    const registry = fakeRegistry(async (ctx) => {
      seen.push(ctx);
      return { ok: true };
    });

    await registry.execute({ name: "echo", rawArguments: JSON.stringify({ id: "a" }), ctx: ADMIN });

    expect(seen[0]).toBe(ADMIN);
  });

  it("returns a generic error code and not the handler's message", async () => {
    const registry = fakeRegistry(async () => {
      throw new Error("db password is hunter2");
    });

    const result = await registry.execute({ name: "echo", rawArguments: JSON.stringify({ id: "a" }), ctx: ADMIN });

    expect(result).toEqual({ ok: false, code: "TOOL_ERROR" });
    expect(JSON.stringify(result)).not.toContain("hunter2");
  });

  it("serializes results with redacted PII", async () => {
    const registry = fakeRegistry(async () => ({ note: "call 9876543210 or a@b.com" }));

    const result = await registry.execute({ name: "echo", rawArguments: JSON.stringify({ id: "a" }), ctx: ADMIN });

    expect(result.ok).toBe(true);
    expect(result.content).not.toContain("9876543210");
    expect(result.content).not.toContain("a@b.com");
  });

  it("exposes only the tools a role may use, as function definitions", () => {
    expect(defaultToolRegistry.definitionsFor(NGO.role)).toEqual([]);

    const adminNames = defaultToolRegistry.definitionsFor(ADMIN.role).map((d) => d.function.name);
    expect(adminNames).toEqual(["get_escalation_case", "list_verified_ngos"]);
  });

  it("the default tools take an escalation id and a category, and nothing tenant-related", () => {
    const definitions = defaultToolRegistry.definitionsFor(ADMIN.role);
    const escalation = definitions.find((d) => d.function.name === "get_escalation_case");

    expect(Object.keys(escalation.function.parameters.properties)).toEqual(["escalationId"]);
    expect(escalation.function.parameters.additionalProperties).toBe(false);
  });
});

describe("tool result serializer", () => {
  it("truncates oversized results to a marked, valid JSON value", () => {
    const big = { text: "x".repeat(MAX_TOOL_RESULT_CHARS + 10) };

    expect(JSON.parse(serializeToolResult(big))).toEqual({ truncated: true });
  });

  it("redacts nested strings", () => {
    const out = serializeToolResult({ a: [{ b: "mail me at x@y.org" }] });

    expect(out).toContain("[EMAIL]");
    expect(out).not.toContain("x@y.org");
  });
});
