import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Volunteer from "../../src/models/Volunteer.js";

describe("Volunteer indexes", () => {
  const base = (overrides = {}) => ({
    name: "Volunteer",
    email: `v-${new mongoose.Types.ObjectId()}@example.test`,
    location: "Lucknow",
    ngoId: new mongoose.Types.ObjectId(),
    ...overrides,
  });

  it("allows many volunteers without a linked user account", async () => {
    await Volunteer.create(base());
    await expect(Volunteer.create(base())).resolves.toBeTruthy();
  });

  it("rejects two volunteers linked to the same user account", async () => {
    const userId = new mongoose.Types.ObjectId();
    await Volunteer.create(base({ userId }));

    await expect(Volunteer.create(base({ userId }))).rejects.toMatchObject({ code: 11000 });
  });
});
