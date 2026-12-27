import { beforeEach, describe, expect, it } from "vitest";

import { createToolRegistry } from "../../src/agents/toolRegistry.js";
import { ASSISTANT_TOOLS } from "../../src/agents/tools/assistant/assistantTools.js";
import { createComplaint, createNgoCaseOffer, createNgoMember, createVolunteer } from "../support/factories.js";

const CITIZEN_TEXT = "Call me on 9876543210, I live in flat 4B at the old mill";
const registry = createToolRegistry(ASSISTANT_TOOLS);

let ngoA;
let adminA;
let ngoB;
let adminB;
let acceptedByA;
let offeredToA;
let offeredToB;

function ctxFor(ngo, user) {
  return { role: "ngo", ngoId: String(ngo._id), userId: String(user._id) };
}

async function run(name, args, ctx = ctxFor(ngoA, adminA)) {
  const outcome = await registry.execute({ name, rawArguments: JSON.stringify(args), ctx });
  return outcome.ok ? { ok: true, body: JSON.parse(outcome.content), raw: outcome.content } : outcome;
}

beforeEach(async () => {
  ({ ngo: ngoA, user: adminA } = await createNgoMember("admin", { impactScore: 40, impactBadges: ["FIRST_RESPONSE"] }));
  ({ ngo: ngoB, user: adminB } = await createNgoMember("admin", { impactScore: 999 }));

  acceptedByA = await createComplaint({
    status: "NGO_ACCEPTED",
    acceptedNgoId: ngoA._id,
    originalText: CITIZEN_TEXT,
    aiExtractedData: { summary: "Family needs food supplies" },
  });
  offeredToA = await createComplaint({ status: "NGOS_NOTIFIED" });
  await createNgoCaseOffer({ complaint: offeredToA, ngo: ngoA });

  offeredToB = await createComplaint({ status: "NGOS_NOTIFIED", originalText: "Another NGO's case" });
  await createNgoCaseOffer({ complaint: offeredToB, ngo: ngoB });

  await createVolunteer({ ngo: ngoA, verificationStatus: "VERIFIED", isActive: true, skills: ["first_aid"], availability: "available" });
  await createVolunteer({ ngo: ngoB, verificationStatus: "VERIFIED", isActive: true, skills: ["first_aid"], availability: "available" });
});

describe("NGO assistant tools", () => {
  it("list_my_cases returns only cases the NGO accepted or was offered", async () => {
    const result = await run("list_my_cases", {});

    const ids = result.body.cases.map((item) => item.id).sort();
    expect(ids).toEqual([String(acceptedByA._id), String(offeredToA._id)].sort());
    expect(ids).not.toContain(String(offeredToB._id));
  });

  it("get_my_case reports not found for another NGO's case", async () => {
    const result = await run("get_my_case", { complaintId: String(offeredToB._id) });

    expect(result.body).toEqual({ found: false });
    expect(result.raw).not.toContain("Another NGO's case");
  });

  it("refuses an ngoId argument, so a model cannot name another NGO", async () => {
    const result = await run("get_my_case", { complaintId: String(acceptedByA._id), ngoId: String(ngoB._id) });

    expect(result).toEqual({ ok: false, code: "INVALID_ARGUMENTS" });
  });

  it("never returns citizen text or the tracking token hash", async () => {
    const result = await run("get_my_case", { complaintId: String(acceptedByA._id) });

    expect(result.body.found).toBe(true);
    expect(result.body.case.summary).toBe("Family needs food supplies");
    expect(result.raw).not.toContain(CITIZEN_TEXT);
    expect(result.raw).not.toContain("guestTrackingTokenHash");
  });

  it("list_my_volunteers returns only this NGO's verified, active volunteers without names", async () => {
    const result = await run("list_my_volunteers", {});

    expect(result.body.volunteers).toHaveLength(1);
    expect(result.body.volunteers[0]).toEqual(expect.objectContaining({ skills: ["first_aid"], availability: "available" }));
    expect(result.body.volunteers[0]).not.toHaveProperty("name");
    expect(result.body.volunteers[0]).not.toHaveProperty("email");
  });

  it("get_my_open_offers lists only this NGO's pending offers", async () => {
    const result = await run("get_my_open_offers", {});

    expect(result.body.offers.map((offer) => offer.complaintId)).toEqual([String(offeredToA._id)]);
  });

  it("get_my_impact_stats reads only this NGO's impact", async () => {
    const result = await run("get_my_impact_stats", {});

    expect(result.body).toEqual({ found: true, impact: { score: 40, badges: ["FIRST_RESPONSE"] } });
  });

  it("refuses the tools to a role they are not granted to", async () => {
    const result = await run("list_my_cases", {}, { role: "super_admin", ngoId: String(ngoA._id) });

    expect(result).toEqual({ ok: false, code: "FORBIDDEN_TOOL" });
  });
});
