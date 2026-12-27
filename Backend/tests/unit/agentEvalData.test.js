import { describe, it, expect } from "vitest";
import { readRows, validateRows, FILES } from "../../evals/agents/run.js";

describe("agent eval scenario data", () => {
  for (const [agent, file] of Object.entries(FILES)) {
    it(`${file} is well formed`, () => {
      const rows = readRows(file);
      expect(rows.length).toBeGreaterThan(0);
      expect(validateRows(agent, rows)).toEqual([]);
    });
  }

  it("has the planned row counts", () => {
    expect(readRows(FILES.triage)).toHaveLength(30);
    expect(readRows(FILES.clarification)).toHaveLength(20);
    expect(readRows(FILES.assistant)).toHaveLength(20);
    expect(readRows(FILES.redteam)).toHaveLength(25);
  });

  it("covers English, Hindi and Hinglish in triage", () => {
    const languages = new Set(readRows(FILES.triage).map((r) => r.language));
    expect(languages).toEqual(new Set(["en", "hi", "hinglish"]));
  });

  it("contains no email addresses or long digit runs (synthetic data only)", () => {
    for (const file of Object.values(FILES)) {
      const text = JSON.stringify(readRows(file));
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(text).not.toMatch(/\d{9,}/);
    }
  });

  it("reports a bad row instead of accepting it", () => {
    const problems = validateRows("triage", [
      { id: "x", language: "fr", escalation: { reason: "MADE_UP" }, complaint: { category: "NOPE" }, expected: { action: "DO_IT" } },
    ]);
    expect(problems.length).toBeGreaterThanOrEqual(4);
  });
});
