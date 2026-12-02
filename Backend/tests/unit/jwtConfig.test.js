import { describe, expect, it } from "vitest";

import { getJwtSecrets } from "../../src/config/jwtConfig.js";

describe("getJwtSecrets", () => {
  it("rejects a missing refresh secret in production", () => {
    expect(() => getJwtSecrets({ NODE_ENV: "production", JWT_SECRET: "a" })).toThrow(/JWT_REFRESH_SECRET must be set/);
  });

  it("rejects a refresh secret equal to the access secret in production", () => {
    expect(() =>
      getJwtSecrets({ NODE_ENV: "production", JWT_SECRET: "same", JWT_REFRESH_SECRET: "same" }),
    ).toThrow(/must differ/);
  });

  it("rejects a missing access secret in production", () => {
    expect(() => getJwtSecrets({ NODE_ENV: "production", JWT_REFRESH_SECRET: "b" })).toThrow(/JWT_SECRET must be set/);
  });

  it("accepts distinct secrets in production", () => {
    expect(getJwtSecrets({ NODE_ENV: "production", JWT_SECRET: "a", JWT_REFRESH_SECRET: "b" })).toEqual({
      accessSecret: "a",
      refreshSecret: "b",
    });
  });

  it("keeps the fallback outside production", () => {
    expect(getJwtSecrets({ NODE_ENV: "development", JWT_SECRET: "a" }).refreshSecret).toBe("a");
  });
});
