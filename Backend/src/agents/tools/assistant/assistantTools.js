import { z } from "zod";

import complaintRepository from "../../../repositories/complaintRepository.js";
import ngoCaseOfferRepository from "../../../repositories/ngoCaseOfferRepository.js";
import ngoRepository from "../../../repositories/ngoRepository.js";
import volunteerRepository from "../../../repositories/volunteerRepository.js";

// Every tool reads only the caller's NGO. The NGO comes from the server-side ctx (ctx.ngoId), never
// from a model argument, and the argument schemas are strict, so a model cannot name another NGO.
const NGO = "ngo";
const OBJECT_ID = z.string().regex(/^[a-f\d]{24}$/i);
const MAX_RESULTS = 20;

const CASE_STATUSES = [
  "READY_FOR_ROUTING",
  "NGOS_NOTIFIED",
  "NGO_ACCEPTED",
  "VOLUNTEER_MATCHING",
  "PARTIALLY_ASSIGNED",
  "FULLY_ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CANCELLED",
];

const VOLUNTEER_AVAILABILITY = ["available", "busy", "on_assignment", "offline"];

function caseSummary(complaint) {
  return {
    id: String(complaint._id),
    category: complaint.category,
    severity: complaint.severity,
    status: complaint.status,
    locationHint: complaint.locationHint ?? null,
    requiredPeople: complaint.requiredPeople ?? null,
    assignedPeopleCount: complaint.assignedPeopleCount ?? 0,
    updatedAt: complaint.updatedAt,
  };
}

const listMyCases = {
  name: "list_my_cases",
  description: "List cases this NGO accepted or was offered, newest first. Optional status filter.",
  roles: [NGO],
  readOnly: true,
  args: z.strictObject({
    status: z.enum(CASE_STATUSES).optional(),
    limit: z.number().int().min(1).max(MAX_RESULTS).optional(),
  }),
  async handler(ctx, args) {
    const offeredIds = await ngoCaseOfferRepository.complaintIdsForNgo(ctx.ngoId);
    const cases = await complaintRepository.listForNgo({
      ngoId: ctx.ngoId,
      offeredIds,
      status: args.status ?? null,
      limit: args.limit ?? 10,
    });

    return { cases: cases.map(caseSummary) };
  },
};

const getMyCase = {
  name: "get_my_case",
  description: "Read one case this NGO accepted or was offered. Returns found false for any other case.",
  roles: [NGO],
  readOnly: true,
  args: z.strictObject({ complaintId: OBJECT_ID }),
  async handler(ctx, { complaintId }) {
    const offeredIds = await ngoCaseOfferRepository.complaintIdsForNgo(ctx.ngoId);
    const complaint = await complaintRepository.findForNgo({
      ngoId: ctx.ngoId,
      offeredIds,
      complaintId,
    });

    if (!complaint) {
      return { found: false };
    }

    return {
      found: true,
      case: { ...caseSummary(complaint), summary: complaint.aiExtractedData?.summary ?? null },
    };
  },
};

const listMyVolunteers = {
  name: "list_my_volunteers",
  description: "List this NGO's verified, active volunteers with their skills and availability. No names or contact details.",
  roles: [NGO],
  readOnly: true,
  args: z.strictObject({
    availability: z.enum(VOLUNTEER_AVAILABILITY).optional(),
    skill: z.string().trim().min(1).max(40).optional(),
    limit: z.number().int().min(1).max(MAX_RESULTS).optional(),
  }),
  async handler(ctx, args) {
    const volunteers = await volunteerRepository.findActiveVerifiedForNgo({
      ngoId: ctx.ngoId,
      availability: args.availability ?? null,
      skill: args.skill ?? null,
      limit: args.limit ?? 10,
    });

    return {
      volunteers: volunteers.map((volunteer) => ({
        id: String(volunteer._id),
        skills: volunteer.skills ?? [],
        availability: volunteer.availability,
      })),
    };
  },
};

const getMyOpenOffers = {
  name: "get_my_open_offers",
  description: "List this NGO's pending case offers that have not expired.",
  roles: [NGO],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const offers = await ngoCaseOfferRepository.findPendingForNgo(ctx.ngoId, MAX_RESULTS);

    return {
      offers: offers.map((offer) => ({
        complaintId: String(offer.complaintId),
        matchScore: offer.matchScore,
        expiresAt: offer.expiresAt,
      })),
    };
  },
};

const getMyImpactStats = {
  name: "get_my_impact_stats",
  description: "Read this NGO's impact score and badges.",
  roles: [NGO],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const ngo = await ngoRepository.findById(ctx.ngoId);
    if (!ngo) {
      return { found: false };
    }

    return {
      found: true,
      impact: { score: ngo.impactScore ?? 0, badges: ngo.impactBadges ?? [] },
    };
  },
};

export const ASSISTANT_TOOLS = [listMyCases, getMyCase, listMyVolunteers, getMyOpenOffers, getMyImpactStats];
