import NgoCaseOffer from "../models/NgoCaseOffer.js";
import { announceOffersClosed } from "../services/domainEvents.js";

class NgoCaseOfferRepository {
  async create(offerData) {
    return await NgoCaseOffer.create(offerData);
  }

  async findByComplaintId(complaintId) {
    return await NgoCaseOffer.find({ complaintId }).sort({
      matchScore: -1,
      createdAt: 1,
    });
  }

  async findByNgoIdAndStatus(ngoId, status) {
    return await NgoCaseOffer.find({
      ngoId,
      status,
    })
      .populate({
        path: "complaintId",
        select: [
          "complaintId",
          "originalText",
          "locationHint",
          "category",
          "severity",
          "requiredPeople",
          "requiredSkills",
          "status",
          "createdAt",
        ].join(" "),
      })
      .sort({
        matchScore: -1,
        createdAt: -1,
      });
  }

  async findByIdAndNgoId(offerId, ngoId) {
    return await NgoCaseOffer.findOne({
      _id: offerId,
      ngoId,
    });
  }

  async markAcceptedIfPending(offerId, ngoId) {
    return await NgoCaseOffer.findOneAndUpdate(
      {
        _id: offerId,
        ngoId,
        status: "PENDING",
      },
      {
        $set: {
          status: "ACCEPTED",
          respondedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async markRejectedIfPending(offerId, ngoId) {
    return await NgoCaseOffer.findOneAndUpdate(
      {
        _id: offerId,
        ngoId,
        status: "PENDING",
      },
      {
        $set: {
          status: "REJECTED",
          respondedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async markExpiredIfPending(offerId, ngoId) {
    return await NgoCaseOffer.findOneAndUpdate(
      {
        _id: offerId,
        ngoId,
        status: "PENDING",
      },
      {
        $set: {
          status: "EXPIRED",
          respondedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  // Used when another NGO wins the atomic complaint claim.
  async cancelOfferIfAccepted(offerId, ngoId) {
    return await NgoCaseOffer.findOneAndUpdate(
      {
        _id: offerId,
        ngoId,
        status: "ACCEPTED",
      },
      {
        $set: {
          status: "CANCELLED",
          respondedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
      },
    );
  }

  // Once one NGO accepts, all other open offers must stop.
  async cancelOtherOpenOffers(complaintId, acceptedOfferId) {
    const filter = {
      complaintId,
      _id: { $ne: acceptedOfferId },
      status: { $in: ["PENDING", "ACCEPTED"] },
    };
    // updateMany skips document hooks, so note who is affected for the live stream.
    const affected = await NgoCaseOffer.find(filter).select("ngoId").lean();
    const result = await NgoCaseOffer.updateMany(filter, {
      $set: {
        status: "CANCELLED",
        respondedAt: new Date(),
      },
    });

    void announceOffersClosed("offer.cancelled", affected.map((offer) => offer.ngoId), complaintId);

    return result;
  }

  // Used when an NGO is rejected or suspended: its open offers stop at once.
  // Returns the affected complaint IDs so the caller can redispatch them.
  async cancelPendingForNgo(ngoId) {
    const pending = await NgoCaseOffer.find({ ngoId, status: "PENDING" })
      .select("complaintId")
      .lean();

    if (pending.length === 0) {
      return [];
    }

    await NgoCaseOffer.updateMany(
      { ngoId, status: "PENDING" },
      {
        $set: {
          status: "CANCELLED",
          respondedAt: new Date(),
        },
      },
    );

    void announceOffersClosed("offer.cancelled", [ngoId]);

    return [...new Set(pending.map((offer) => String(offer.complaintId)))];
  }

  async expirePendingOffersForNgoId(ngoId) {
    const result = await NgoCaseOffer.updateMany(
      {
        ngoId,
        status: "PENDING",
        expiresAt: { $lte: new Date() },
      },
      {
        $set: {
          status: "EXPIRED",
          respondedAt: new Date(),
        },
      },
    );

    if (result.modifiedCount > 0) void announceOffersClosed("offer.expired", [ngoId]);

    return result;
  }

  // Complaints this NGO was offered. Used to scope assistant reads to the caller's own cases.
  async complaintIdsForNgo(ngoId) {
    return await NgoCaseOffer.distinct("complaintId", { ngoId });
  }

  // The NGO's own pending offers that have not expired. Only ids, status and timing.
  async findPendingForNgo(ngoId, limit) {
    return await NgoCaseOffer.find({ ngoId, status: "PENDING", expiresAt: { $gt: new Date() } })
      .select("complaintId matchScore expiresAt")
      .sort({ expiresAt: 1 })
      .limit(limit)
      .lean();
  }
}

export default new NgoCaseOfferRepository();
