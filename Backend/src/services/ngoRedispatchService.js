import { announceOffersCreated } from "./domainEvents.js";
import Complaint from "../models/Complaint.js";
import NGO from "../models/NGO.js";
import NgoCaseOffer from "../models/NgoCaseOffer.js";

import { getNgoOfferExpiryConfig } from "../config/ngoOfferExpiryConfig.js";
import { getNgoRedispatchConfig } from "../config/ngoRedispatchConfig.js";
import { getLocationConfig } from "../config/locationConfig.js";
import { haversineKm, proximity, readPoint } from "../utils/geo.js";
import notificationService from "./notificationService.js";
import { logger } from "../utils/logger.js";

const ROUTABLE_COMPLAINT_STATUSES = ["READY_FOR_ROUTING", "NGOS_NOTIFIED"];

const ACTIVE_NGO_CASE_STATUSES = [
  "NGO_ACCEPTED",
  "VOLUNTEER_MATCHING",
  "PARTIALLY_ASSIGNED",
  "FULLY_ASSIGNED",
  "IN_PROGRESS",
];

class NgoRedispatchService {
  isNgoOfferNotificationEnabled() {
    return (
      String(process.env.NOTIFICATION_NGO_OFFER_ENABLED || "true")
        .trim()
        .toLowerCase() === "true"
    );
  }

  normalizeText(value = "") {
    return String(value)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  getTextTokens(value = "") {
    return this.normalizeText(value)
      .split(" ")
      .filter((token) => token.length >= 4);
  }

  getServiceAreaTexts(serviceAreas = []) {
    const values = [];

    for (const serviceArea of serviceAreas || []) {
      if (typeof serviceArea === "string") {
        values.push(serviceArea);
        continue;
      }

      if (serviceArea && typeof serviceArea === "object") {
        const possibleValues = [
          serviceArea.name,
          serviceArea.area,
          serviceArea.city,
          serviceArea.district,
          serviceArea.state,
          serviceArea.label,
        ];

        for (const value of possibleValues) {
          if (typeof value === "string") {
            values.push(value);
          }
        }
      }
    }

    return values;
  }

  getLocationMatchScore(locationHint, serviceAreas) {
    const complaintLocation = this.normalizeText(locationHint);

    const ngoLocations = this.getServiceAreaTexts(serviceAreas);

    if (!complaintLocation || ngoLocations.length === 0) {
      return {
        matches: true,
        score: 10,
      };
    }

    const complaintTokens = this.getTextTokens(complaintLocation);

    for (const ngoLocation of ngoLocations) {
      const normalizedNgoLocation = this.normalizeText(ngoLocation);

      if (
        complaintLocation.includes(normalizedNgoLocation) ||
        normalizedNgoLocation.includes(complaintLocation)
      ) {
        return {
          matches: true,
          score: 100,
        };
      }

      const ngoTokenSet = new Set(this.getTextTokens(normalizedNgoLocation));

      const commonTokenCount = complaintTokens.filter((token) =>
        ngoTokenSet.has(token),
      ).length;

      if (commonTokenCount >= 1) {
        return {
          matches: true,
          score: 60,
        };
      }
    }

    return {
      matches: false,
      score: 0,
    };
  }

  getNgoCapacityLimit(ngo) {
    const { defaultMaxActiveCases } = getNgoRedispatchConfig();

    const configuredLimit = Number(
      ngo.capacityConfig?.maxConcurrent ??
        ngo.capacityConfig?.maxConcurrentCases ??
        defaultMaxActiveCases,
    );

    if (!Number.isFinite(configuredLimit) || configuredLimit < 1) {
      return defaultMaxActiveCases;
    }

    return configuredLimit;
  }

  getOfferBatchSize(severity) {
    const { batchSize, highSeverityBatchSize } = getNgoRedispatchConfig();

    if (severity === "HIGH" || severity === "CRITICAL") {
      return highSeverityBatchSize;
    }

    return batchSize;
  }

  async getActiveCaseCountsByNgo(ngoIds) {
    if (ngoIds.length === 0) {
      return new Map();
    }

    const rows = await Complaint.aggregate([
      {
        $match: {
          acceptedNgoId: {
            $in: ngoIds,
          },

          status: {
            $in: ACTIVE_NGO_CASE_STATUSES,
          },
        },
      },

      {
        $group: {
          _id: "$acceptedNgoId",
          activeCaseCount: {
            $sum: 1,
          },
        },
      },
    ]);

    return new Map(rows.map((row) => [String(row._id), row.activeCaseCount]));
  }

  async findRankedEligibleNgos(complaint, previouslyOfferedNgoIds) {
    const category = String(complaint.category || "").trim();

    if (!category) {
      return [];
    }

    const candidateNgos = await NGO.find({
      verificationStatus: "VERIFIED",

      supportedCategories: category,

      _id: {
        $nin: previouslyOfferedNgoIds,
      },
    })
      .select(
        [
          "_id",
          "name",
          "email",
          "userId",
          "supportedCategories",
          "serviceAreas",
          "serviceCenter",
          "serviceRadiusKm",
          "capacityConfig",
          "responseSlaMinutes",
          "reliabilityScore",
        ].join(" "),
      )
      .lean();

    const activeCaseCounts = await this.getActiveCaseCountsByNgo(
      candidateNgos.map((ngo) => ngo._id),
    );

    const rankedNgos = [];
    // Distance only counts when the citizen shared a usable point AND the NGO
    // set a service centre; otherwise the score is exactly the text-based one.
    const complaintPoint = readPoint(complaint.location);
    const { defaultNgoRadiusKm, ngoDistanceWeight, maxAccuracyMeters } = getLocationConfig();
    const usablePoint = complaintPoint && !(complaint.locationAccuracyM > maxAccuracyMeters) ? complaintPoint : null;

    for (const ngo of candidateNgos) {
      const locationResult = this.getLocationMatchScore(
        complaint.locationHint,
        ngo.serviceAreas,
      );

      if (!locationResult.matches) {
        continue;
      }

      const maxActiveCases = this.getNgoCapacityLimit(ngo);

      const activeCaseCount = activeCaseCounts.get(String(ngo._id)) || 0;

      if (activeCaseCount >= maxActiveCases) {
        continue;
      }

      const availableCapacity = maxActiveCases - activeCaseCount;

      const capacityScore = (availableCapacity / maxActiveCases) * 25;

      const responseSlaMinutes = Number(ngo.responseSlaMinutes || 60);

      const responseScore = Math.max(0, 25 - Math.min(responseSlaMinutes, 25));

      const reliabilityScore = Math.max(
        0,
        Math.min(100, Number(ngo.reliabilityScore || 0)),
      );

      const ngoPoint = usablePoint ? readPoint(ngo.serviceCenter) : null;
      const distanceKm = ngoPoint ? haversineKm(usablePoint, ngoPoint) : null;
      const distanceScore = distanceKm === null ? 0 : ngoDistanceWeight * proximity(distanceKm, Number(ngo.serviceRadiusKm) || defaultNgoRadiusKm);

      const finalScore =
        locationResult.score +
        capacityScore +
        responseScore +
        reliabilityScore * 0.1 +
        distanceScore;

      rankedNgos.push({
        ngo,
        finalScore: Number(finalScore.toFixed(4)),
        distanceKm: distanceKm === null ? null : Number(distanceKm.toFixed(2)),
      });
    }

    return rankedNgos.sort(
      (first, second) => second.finalScore - first.finalScore,
    );
  }

  buildNgoOfferEmailBody(complaint) {
    return (
      `🚨 NEW INCIDENT ROUTED TO YOUR NGO\n\n` +
      `A new emergency complaint has been routed to your NGO by the ReliefSync AI engine.\n\n` +
      `Complaint ID: ${complaint.complaintId}\n` +
      `Category: ${complaint.category || "General"}\n` +
      `Severity: ${complaint.severity || "Medium"}\n` +
      `Location Landmark: ${complaint.locationHint || "General"}\n\n` +
      `AI Case Summary:\n"${complaint.aiExtractedData?.summary || complaint.originalText || "No summary available."}"\n\n` +
      `Please log in to your NGO Dashboard immediately to accept or decline this case offer before it expires.\n\n` +
      `Thank you,\nReliefSync AI Team`
    );
  }

  async queueNgoOfferNotifications({
    complaint,
    dispatchWave,
    trigger,
    offers,
  }) {
    if (!this.isNgoOfferNotificationEnabled()) {
      return;
    }

    // Routed entirely through the idempotent outbox (Path A) — including
    // EMAIL — so NGO offer alerts get the same retry/audit guarantees as
    // every other notification, instead of firing un-queued and un-retried.
    const results = await Promise.allSettled(
      offers.map(({ ngo, offer }) =>
        notificationService.createAndQueueNotification({
          idempotencyKey: `ngo-case-offer-${offer._id}`,

          type: "NGO_CASE_OFFER_CREATED",

          recipientType: "NGO",

          recipientUserId: ngo.userId || null,

          ngoId: ngo._id,

          complaintId: complaint._id,

          ngoCaseOfferId: offer._id,

          channel: ngo.email ? "EMAIL" : "CONSOLE",

          subject: `🚨 Urgent Case Offer: ${complaint.complaintId}`,

          message: this.buildNgoOfferEmailBody(complaint),

          payload: {
            complaintPublicId: complaint.complaintId,
            category: complaint.category || null,
            severity: complaint.severity || null,
            locationHint: complaint.locationHint || null,
            expiresAt: offer.expiresAt,
            dispatchWave,
            trigger,
            recipientEmail: ngo.email || null,
          },
        }),
      ),
    );

    for (const result of results) {
      if (result.status === "rejected") {
        logger.warn(`⚠️ NGO notification could not be created: ${result.reason?.message || "Unknown error"}`);
      }
    }
  }

  // Offers a case to one NGO that the normal ranking would consider right now. An approved triage
  // proposal uses this. The NGO still has to pass the same VERIFIED, category, capacity and
  // previous-offer rules as a wave, because it comes from findRankedEligibleNgos.
  async offerToEligibleNgo({ complaintId, ngoId, trigger = "AGENT_APPROVED" }) {
    const complaint = await Complaint.findOne({
      _id: complaintId,
      acceptedNgoId: null,
      status: { $in: ROUTABLE_COMPLAINT_STATUSES },
    }).lean();

    if (!complaint) {
      return { offered: false, reason: "COMPLAINT_NOT_ROUTEABLE" };
    }

    const previousOffers = await NgoCaseOffer.find({ complaintId: complaint._id })
      .select("ngoId dispatchWave")
      .lean();

    const ranked = await this.findRankedEligibleNgos(
      complaint,
      previousOffers.map((offer) => offer.ngoId),
    );
    const match = ranked.find(({ ngo }) => String(ngo._id) === String(ngoId));

    if (!match) {
      return { offered: false, reason: "NGO_NOT_ELIGIBLE" };
    }

    const dispatchWave =
      previousOffers.reduce((maximum, offer) => Math.max(maximum, Number(offer.dispatchWave || 1)), 0) + 1;
    const { offerExpiryMinutes } = getNgoOfferExpiryConfig();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + offerExpiryMinutes * 60 * 1000);

    await NgoCaseOffer.bulkWrite([
      {
        updateOne: {
          filter: { complaintId: complaint._id, ngoId: match.ngo._id },
          update: {
            $setOnInsert: {
              complaintId: complaint._id,
              ngoId: match.ngo._id,
              status: "PENDING",
              expiresAt,
              expiredAt: null,
              dispatchWave,
              matchScore: match.finalScore,
            },
          },
          upsert: true,
        },
      },
    ]);

    const offer = await NgoCaseOffer.findOne({ complaintId: complaint._id, ngoId: match.ngo._id }).lean();

    void announceOffersCreated([match.ngo._id], complaint._id);

    await Complaint.updateOne(
      { _id: complaint._id, acceptedNgoId: null, status: { $in: ROUTABLE_COMPLAINT_STATUSES } },
      {
        $set: { status: "NGOS_NOTIFIED", lastNgoRedispatchAt: now },
        $addToSet: { candidateNgoIds: match.ngo._id },
      },
    );

    await this.queueNgoOfferNotifications({
      complaint,
      dispatchWave,
      trigger,
      offers: [{ ngo: match.ngo, offer }],
    });

    return { offered: true, dispatchWave };
  }

  async dispatchNextNgoWave({ complaintId, trigger = "OFFER_EXPIRY" }) {
    const now = new Date();

    const { lockSeconds } = getNgoRedispatchConfig();

    const lockUntil = new Date(now.getTime() + lockSeconds * 1000);

    const lockedComplaint = await Complaint.findOneAndUpdate(
      {
        _id: complaintId,

        acceptedNgoId: null,

        status: {
          $in: ROUTABLE_COMPLAINT_STATUSES,
        },

        $or: [
          {
            ngoDispatchLockUntil: null,
          },
          {
            ngoDispatchLockUntil: {
              $lte: now,
            },
          },
        ],
      },

      {
        $set: {
          ngoDispatchLockUntil: lockUntil,
        },
      },

      {
        returnDocument: "after",
      },
    );

    if (!lockedComplaint) {
      return {
        dispatched: false,
        reason: "COMPLAINT_NOT_ROUTEABLE_OR_ALREADY_LOCKED",
      };
    }

    try {
      // Note: We do NOT early-exit if pending offers exist — the $nin previouslyOfferedNgoIds
      // already deduplicates, so new NGOs that were not previously offered will still be found.
      // Removing this guard ensures subsequent dispatch waves reach all remaining NGOs.

      const previousOffers = await NgoCaseOffer.find({
        complaintId: lockedComplaint._id,
      })
        .select("ngoId dispatchWave")
        .lean();

      const previouslyOfferedNgoIds = previousOffers.map(
        (offer) => offer.ngoId,
      );

      const rankedNgos = await this.findRankedEligibleNgos(
        lockedComplaint,
        previouslyOfferedNgoIds,
      );

      if (rankedNgos.length === 0) {
        logger.info(`⚠️ No remaining eligible NGO found for complaint ${lockedComplaint.complaintId}`);

        return {
          dispatched: false,
          reason: "NO_REMAINING_ELIGIBLE_NGOS",
          complaintId: lockedComplaint._id,
        };
      }

      const maxPreviousWave = previousOffers.reduce(
        (maximumWave, offer) =>
          Math.max(maximumWave, Number(offer.dispatchWave || 1)),
        0,
      );

      const dispatchWave = maxPreviousWave + 1;

      const batchSize = this.getOfferBatchSize(lockedComplaint.severity);

      const nextWave = rankedNgos
        .slice(0, batchSize)
        .map(({ ngo, finalScore }) => ({ ngo, matchScore: finalScore }));

      const { offerExpiryMinutes } = getNgoOfferExpiryConfig();

      const expiresAt = new Date(
        now.getTime() + offerExpiryMinutes * 60 * 1000,
      );

      const nextNgoIds = nextWave.map(({ ngo }) => ngo._id);

      await NgoCaseOffer.bulkWrite(
        nextWave.map(({ ngo, matchScore }) => ({
          updateOne: {
            filter: {
              complaintId: lockedComplaint._id,
              ngoId: ngo._id,
            },

            update: {
              $setOnInsert: {
                complaintId: lockedComplaint._id,
                ngoId: ngo._id,
                status: "PENDING",
                expiresAt,
                expiredAt: null,
                dispatchWave,
                matchScore,
                // NOTE: Do NOT set createdAt/updatedAt here — NgoCaseOffer has
                // timestamps: true so Mongoose auto-injects them. Manually setting
                // updatedAt in $setOnInsert conflicts with Mongoose's $set injection.
              },
            },

            upsert: true,
          },
        })),
      );

      void announceOffersCreated(nextNgoIds, lockedComplaint._id);

      const complaintUpdate = {
        $set: {
          status: "NGOS_NOTIFIED",
          lastNgoRedispatchAt: now,
        },

        $addToSet: {
          candidateNgoIds: {
            $each: nextNgoIds,
          },
        },
      };

      if (trigger !== "INITIAL_ROUTING") {
        complaintUpdate.$inc = {
          ngoRedispatchCount: 1,
        };
      }

      const updatedComplaint = await Complaint.findOneAndUpdate(
        {
          _id: lockedComplaint._id,
          acceptedNgoId: null,
        },
        complaintUpdate,
        {
          returnDocument: "after",
        },
      );

      if (!updatedComplaint) {
        await NgoCaseOffer.updateMany(
          {
            complaintId: lockedComplaint._id,

            ngoId: {
              $in: nextNgoIds,
            },

            status: "PENDING",
            dispatchWave,
          },

          {
            $set: {
              status: "CANCELLED",
              cancelledAt: new Date(),
              cancellationReason: "COMPLAINT_WAS_ACCEPTED_DURING_DISPATCH",
            },
          },
        );

        return {
          dispatched: false,
          reason: "COMPLAINT_WAS_ACCEPTED_DURING_DISPATCH",
        };
      }

      const createdOffers = await NgoCaseOffer.find({
        complaintId: updatedComplaint._id,

        ngoId: {
          $in: nextNgoIds,
        },

        status: "PENDING",
        dispatchWave,
      })
        .select("_id ngoId expiresAt dispatchWave")
        .lean();

      const offerByNgoId = new Map(
        createdOffers.map((offer) => [String(offer.ngoId), offer]),
      );

      await this.queueNgoOfferNotifications({
        complaint: updatedComplaint,
        dispatchWave,
        trigger,
        offers: nextWave
          .map(({ ngo }) => ({
            ngo,
            offer: offerByNgoId.get(String(ngo._id)),
          }))
          .filter(({ offer }) => Boolean(offer)),
      });

      logger.info(`📨 NGO wave ${dispatchWave} created for ${updatedComplaint.complaintId}. NGOs=${nextNgoIds.length}, Trigger=${trigger}`);

      return {
        dispatched: true,
        complaint: updatedComplaint,
        dispatchWave,
        offeredNgoIds: nextNgoIds,
        expiresAt,
      };
    } finally {
      await Complaint.updateOne(
        {
          _id: lockedComplaint._id,
        },
        {
          $set: {
            ngoDispatchLockUntil: null,
          },
        },
      );
    }
  }
}

export default new NgoRedispatchService();
