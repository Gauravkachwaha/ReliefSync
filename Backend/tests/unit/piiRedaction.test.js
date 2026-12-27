import { describe, expect, it } from "vitest";

import { redactPii } from "../../src/utils/piiRedaction.js";

describe("redactPii (parity with AI-Service pii_redaction.py)", () => {
  it("returns empty input unchanged", () => {
    expect(redactPii("")).toBe("");
    expect(redactPii(null)).toBe(null);
  });

  it("redacts emails, phone numbers and long identifiers", () => {
    expect(redactPii("mail ravi@example.com")).toBe("mail [EMAIL]");
    expect(redactPii("call 9876543210")).toBe("call [PHONE]");
    expect(redactPii("call +91 98765 43210")).toBe("call [PHONE]");
    expect(redactPii("aadhaar 1234 5678 9012")).toBe("aadhaar [ID]");
    expect(redactPii("pan ABCDE1234F")).toBe("pan [ID]");
    expect(redactPii("ref 12345678")).toBe("ref [ID]");
  });

  it("leaves short numbers and ordinary words alone", () => {
    expect(redactPii("3 families on road 12")).toBe("3 families on road 12");
  });
});
