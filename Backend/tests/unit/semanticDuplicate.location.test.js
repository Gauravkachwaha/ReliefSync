import { describe, expect, it } from "vitest";

import semanticDuplicateService from "../../src/services/semanticDuplicateService.js";

describe("duplicate check matches locations in any script", () => {
  it("treats a Devanagari area name as matching a longer location that contains it", () => {
    expect(
      semanticDuplicateService.hasCompatibleLocation("अलीगंज लखनऊ", "अलीगंज"),
    ).toBe(true);
  });

  it("keeps Latin location matching as before", () => {
    expect(
      semanticDuplicateService.hasCompatibleLocation("Aliganj Lucknow", "Aliganj"),
    ).toBe(true);
  });

  it("does not match two different Devanagari areas", () => {
    expect(
      semanticDuplicateService.hasCompatibleLocation("अलीगंज", "हज़रतगंज"),
    ).toBe(false);
  });

  it("keeps short Devanagari place words such as नगर", () => {
    expect(
      semanticDuplicateService.hasCompatibleLocation("राम नगर", "नगर"),
    ).toBe(true);
  });

  it("still ignores punctuation in locations", () => {
    expect(
      semanticDuplicateService.hasCompatibleLocation("Aliganj, Lucknow!", "aliganj lucknow"),
    ).toBe(true);
  });
});
