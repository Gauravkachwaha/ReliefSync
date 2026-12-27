import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import authService from "../../src/services/authService.js";
import userRepository from "../../src/repositories/userRepository.js";

// Unknown and inactive accounts must do the same bcrypt work as a real login,
// otherwise response time reveals which emails have accounts.
describe("login timing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("runs a bcrypt compare for an unknown email", async () => {
    vi.spyOn(userRepository, "findByEmail").mockResolvedValue(null);
    const compareSpy = vi.spyOn(bcrypt, "compare");

    await expect(authService.login("nobody@example.test", "wrong")).rejects.toMatchObject({
      status: 401,
    });

    expect(compareSpy).toHaveBeenCalledTimes(1);
  });

  it("runs a bcrypt compare for an inactive account", async () => {
    const hash = await bcrypt.hash("correct-password", 4);
    vi.spyOn(userRepository, "findByEmail").mockResolvedValue({
      isActive: false,
      password: hash,
    });
    const compareSpy = vi.spyOn(bcrypt, "compare");

    await expect(authService.login("inactive@example.test", "correct-password")).rejects.toMatchObject({
      status: 401,
    });

    expect(compareSpy).toHaveBeenCalledTimes(1);
  });
});
