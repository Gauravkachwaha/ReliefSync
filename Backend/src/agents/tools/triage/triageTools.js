import { z } from "zod";

import complaintRepository from "../../../repositories/complaintRepository.js";
import ngoCaseOfferRepository from "../../../repositories/ngoCaseOfferRepository.js";
import semanticDuplicateService from "../../../services/semanticDuplicateService.js";
import ngoRedispatchService from "../../../services/ngoRedispatchService.js";
import aiService from "../../../services/aiService.js";
import { redactPii } from "../../../utils/piiRedaction.js";

const SUPER_ADMIN = "super_admin";
const MAX_OFFERS = 20;
const MAX_NGOS = 10;
const EXCERPT_CHARS = 300;

// Every triage tool reads the case from the server-side ctx.complaintId, which the escalation
// job sets. The model never supplies a case or NGO scope. Argument schemas are strict and empty
// where the case is implicit, so the model cannot redirect a tool to another complaint.
async function loadCase(ctx) {
  if (!ctx.complaintId) {
    throw new Error("Triage context has no complaint");
  }

  const complaint = await complaintRepository.findById(ctx.complaintId);
  if (!complaint) {
    return null;
  }

  return complaint;
}

const getCase = {
  name: "get_case",
  description:
    "Read the escalated case: category, severity, status, location hint and a masked excerpt of the report.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const complaint = await loadCase(ctx);
    if (!complaint) {
      return { found: false };
    }

    return {
      found: true,
      complaint: {
        id: String(complaint._id),
        category: complaint.category,
        severity: complaint.severity,
        status: complaint.status,
        locationHint: complaint.locationHint ? redactPii(complaint.locationHint) : null,
        excerpt: redactPii(complaint.originalText || "").slice(0, EXCERPT_CHARS),
      },
    };
  },
};

const getOfferHistory = {
  name: "get_offer_history",
  description: "List the NGO offers already made for this case and their outcomes.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const offers = await ngoCaseOfferRepository.findByComplaintId(ctx.complaintId);

    return {
      total: offers.length,
      offers: offers.slice(0, MAX_OFFERS).map((offer) => ({
        ngoId: String(offer.ngoId),
        status: offer.status,
        dispatchWave: offer.dispatchWave,
        matchScore: offer.matchScore,
      })),
    };
  },
};

const findDuplicateCandidates = {
  name: "find_duplicate_candidates",
  description: "Check whether this case looks like a recent semantic duplicate of another report.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const complaint = await loadCase(ctx);
    if (!complaint) {
      return { found: false };
    }

    const result = await semanticDuplicateService.checkForPossibleDuplicate({
      text: complaint.originalText,
      locationHint: complaint.locationHint,
    });

    const matchId = result.semanticDuplicateOfComplaintId
      ? String(result.semanticDuplicateOfComplaintId)
      : null;

    // A case is never reported as its own duplicate.
    const candidate =
      matchId && matchId !== String(complaint._id)
        ? { complaintId: matchId, score: result.semanticDuplicateScore }
        : null;

    return {
      found: true,
      status: result.semanticDuplicateStatus,
      candidate,
    };
  },
};

const findEligibleNgos = {
  name: "find_eligible_ngos",
  description:
    "List VERIFIED NGOs that could take this case now, ranked, excluding NGOs already offered.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const complaint = await loadCase(ctx);
    if (!complaint) {
      return { found: false };
    }

    const offers = await ngoCaseOfferRepository.findByComplaintId(ctx.complaintId);
    const alreadyOffered = offers.map((offer) => offer.ngoId);

    // findRankedEligibleNgos only returns VERIFIED NGOs in the case's category.
    const ranked = await ngoRedispatchService.findRankedEligibleNgos(complaint, alreadyOffered);

    return {
      found: true,
      ngos: ranked.slice(0, MAX_NGOS).map(({ ngo, finalScore, distanceKm }) => ({
        id: String(ngo._id),
        name: ngo.name,
        score: finalScore,
        distanceKm,
      })),
    };
  },
};

const searchGuidelines = {
  name: "search_guidelines",
  description: "Search the relief guidelines for advice relevant to a question about this case.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({
    query: z.string().min(3).max(300),
  }),
  async handler(_ctx, { query }) {
    const response = await aiService.retrieveGuidelines({
      query: redactPii(query),
      topK: 4,
    });

    return {
      chunks: (response.chunks || []).map((chunk) => ({
        id: chunk.id,
        source: chunk.source,
        text: chunk.text,
        score: chunk.score,
      })),
    };
  },
};

const findSimilarResolvedCases = {
  name: "find_similar_resolved_cases",
  description: "List recently resolved cases in the same category, with their severity. No citizen text.",
  roles: [SUPER_ADMIN],
  readOnly: true,
  args: z.strictObject({}),
  async handler(ctx) {
    const complaint = await loadCase(ctx);
    if (!complaint) {
      return { found: false };
    }

    const resolved = await complaintRepository.findResolvedByCategory(complaint.category, 5);

    return {
      found: true,
      cases: resolved.map((item) => ({
        id: String(item._id),
        severity: item.severity,
        resolvedAt: item.updatedAt,
      })),
    };
  },
};

export const TRIAGE_TOOLS = [
  getCase,
  getOfferHistory,
  findDuplicateCandidates,
  findEligibleNgos,
  searchGuidelines,
  findSimilarResolvedCases,
];
