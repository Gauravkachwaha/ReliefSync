import { z } from "zod";

import complaintRepository from "../../../repositories/complaintRepository.js";
import ngoRepository from "../../../repositories/ngoRepository.js";

// The citizen-facing agent runs with the "public" role only. Its tools return public facts:
// which required fields are missing, and locality names. They never return complaint text,
// tracking data, NGO records or anything about another complaint.
const PUBLIC = "public";
const MAX_LOCALITIES = 8;

const checkRequiredFields = {
  name: "check_required_fields",
  description: "Check which details are missing from this report: location, number of people, and type of help.",
  roles: [PUBLIC],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    if (!ctx.complaintId) {
      throw new Error("Clarification context has no complaint");
    }

    const complaint = await complaintRepository.findById(ctx.complaintId);
    if (!complaint) {
      return { found: false };
    }

    const missing = [];
    if (!complaint.locationHint && !complaint.location?.coordinates?.length) {
      missing.push("location");
    }
    if (!complaint.requiredPeople || complaint.requiredPeople < 1) {
      missing.push("people_count");
    }
    if (!complaint.category || complaint.category === "GENERAL_SUPPORT") {
      missing.push("help_type");
    }

    return { found: true, missing };
  },
};

const searchServiceAreaLocalities = {
  name: "search_service_area_localities",
  description: "Find locality names that verified NGOs serve, to suggest a place the citizen may mean.",
  roles: [PUBLIC],
  readOnly: true,
  args: z.strictObject({
    query: z.string().min(2).max(60),
  }),
  async handler(_ctx, { query }) {
    const needle = query.trim().toLowerCase();
    const areas = await ngoRepository.findVerifiedServiceAreas();

    const matches = areas
      .filter((area) => typeof area === "string" && area.toLowerCase().includes(needle))
      .slice(0, MAX_LOCALITIES);

    return { localities: matches };
  },
};

export const CLARIFICATION_TOOLS = [checkRequiredFields, searchServiceAreaLocalities];
