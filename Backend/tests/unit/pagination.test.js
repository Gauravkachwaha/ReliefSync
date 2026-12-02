import { describe, expect, it } from "vitest";

import Volunteer from "../../src/models/Volunteer.js";
import { buildPagination, paginate, paginationQuery } from "../../src/utils/pagination.js";
import { createNgo, createVolunteer } from "../support/factories.js";

describe("pagination helper", () => {
  it("applies defaults and rejects out-of-range values", () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, limit: 50 });
    expect(paginationQuery.parse({ page: "3", limit: "10" })).toEqual({ page: 3, limit: 10 });

    for (const bad of [{ page: 0 }, { page: "x" }, { limit: 101 }, { limit: 0 }, { page: 1.5 }]) {
      expect(paginationQuery.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("builds page metadata", () => {
    expect(buildPagination({ page: 1, limit: 10, total: 25 })).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3, hasMore: true });
    expect(buildPagination({ page: 3, limit: 10, total: 25 }).hasMore).toBe(false);
    expect(buildPagination({ page: 1, limit: 10, total: 0 }).totalPages).toBe(1);
  });

  it("pages in a stable order with no repeats even when timestamps tie", async () => {
    const ngo = await createNgo();
    const sameTime = new Date();
    for (let i = 0; i < 7; i += 1) {
      await createVolunteer({ ngo, createdAt: sameTime });
    }

    const seen = [];
    for (const page of [1, 2, 3]) {
      const { items, pagination } = await paginate(Volunteer, { ngoId: ngo._id }, { page, limit: 3, configure: (q) => q.lean() });
      seen.push(...items.map((v) => String(v._id)));
      expect(pagination.total).toBe(7);
    }

    expect(new Set(seen).size).toBe(7);
    expect(seen).toHaveLength(7);
  });
});
