import Complaint from "../models/Complaint.js";

class ComplaintRepository {
  async create(complaintData) {
    return await Complaint.create(complaintData);
  }

  async findById(id) {
    return await Complaint.findById(id);
  }

  async findByComplaintId(complaintId) {
    return await Complaint.findOne({ complaintId });
  }

  async findByComplaintIdWithTrackingHash(complaintId) {
    return await Complaint.findOne({ complaintId }).select(
      "+guestTrackingTokenHash",
    );
  }

  async findRecentByContentFingerprint(contentFingerprint, sinceDate) {
    return await Complaint.findOne({
      contentFingerprint,
      createdAt: { $gte: sinceDate },
      status: {
        $nin: ["BLOCKED", "REJECTED_AS_SPAM", "CANCELLED"],
      },
    }).sort({ createdAt: -1 });
  }

  // Resolved cases in one category, for "how was this handled before". No citizen text.
  async findResolvedByCategory(category, limit) {
    return await Complaint.find({ category, status: "RESOLVED" })
      .select("_id category severity status updatedAt")
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean();
  }

  async findRecentSemanticCandidates(sinceDate, maxCandidates = 150) {
    return await Complaint.find({
      createdAt: { $gte: sinceDate },
      semanticEmbedding: {
        $exists: true,
        $ne: [],
      },
      status: {
        $nin: ["BLOCKED", "REJECTED_AS_SPAM", "CANCELLED", "DUPLICATE"],
      },
    })
      .select(
        [
          "complaintId",
          "originalText",
          "locationHint",
          "semanticEmbeddingModelName",
          "+semanticEmbedding",
        ].join(" "),
      )
      .sort({
        createdAt: -1,
      })
      .limit(maxCandidates);
  }

  // Complaints the shadow classifier scored in a window. Capped, so one run stays bounded.
  async findScoredForHealth({ from, to }, limit) {
    return await Complaint.find({ mlClassifierScoredAt: { $gte: from, $lt: to } })
      .select("category severity mlPredictedCategory mlPredictedSeverity mlCategoryConfidence mlSeverityConfidence aiExtractedData.category aiExtractedData.severity")
      .sort({ mlClassifierScoredAt: -1 })
      .limit(limit)
      .lean();
  }

  // Conditional status change: moves the case only from one of the allowed states.
  // Returns null when the case has already moved on.
  async transitionIf(id, fromStatuses, toStatus, { extraFilter = {}, extraSet = {} } = {}) {
    return await Complaint.findOneAndUpdate(
      { _id: id, status: { $in: fromStatuses }, ...extraFilter },
      { $set: { ...extraSet, status: toStatus } },
      { returnDocument: "after" },
    );
  }

  // Applies a classification correction only while the category and severity
  // still match what the reviewer saw. Returns null when they have moved on.
  async updateClassificationIf(id, expected, fields) {
    return await Complaint.findOneAndUpdate(
      { _id: id, category: expected.category, severity: expected.severity },
      { $set: fields },
      { returnDocument: "after" },
    );
  }

  async updateById(id, updateData) {
    return await Complaint.findByIdAndUpdate(id, updateData, {
      returnDocument: "after",
      runValidators: true,
    });
  }

  // Moves a case out of NEEDS_CLARIFICATION into PROCESSING and counts the
  // round, in one conditional write. Returns null when another request already
  // claimed the case or the round cap is reached.
  async claimForClarification(id, maxRounds, fields) {
    return await Complaint.findOneAndUpdate(
      {
        _id: id,
        status: "NEEDS_CLARIFICATION",
        clarificationCount: { $lt: maxRounds },
      },
      {
        $set: { ...fields, status: "PROCESSING" },
        $inc: { clarificationCount: 1 },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  // Stores the agent's questions only while the same clarification round is still open.
  async saveClarificationQuestions({ id, round, questions, language }) {
    return await Complaint.findOneAndUpdate(
      { _id: id, status: "NEEDS_CLARIFICATION", clarificationCount: round },
      { $set: { clarificationQuestions: questions, clarificationLanguage: language } },
      { returnDocument: "after", runValidators: true },
    );
  }

  // Citizen feedback is accepted once: the write only matches a resolved
  // complaint that has no rating yet.
  async recordFeedbackOnce(id, feedback) {
    return await Complaint.findOneAndUpdate(
      { _id: id, status: "RESOLVED", "feedback.rating": null },
      { $set: { feedback } },
      { returnDocument: "after", runValidators: true },
    );
  }

  async moveExhaustedClarificationToReview(id, maxRounds) {
    return await Complaint.findOneAndUpdate(
      {
        _id: id,
        status: "NEEDS_CLARIFICATION",
        clarificationCount: { $gte: maxRounds },
      },
      { $set: { status: "REVIEW_REQUIRED" } },
      { returnDocument: "after" },
    );
  }

  async finishProcessing(id, status) {
    return await Complaint.findOneAndUpdate(
      { _id: id, status: "PROCESSING" },
      { $set: { status } },
      { returnDocument: "after" },
    );
  }

  async countActiveAcceptedCasesByNgoId(ngoId) {
    return await Complaint.countDocuments({
      acceptedNgoId: ngoId,
      status: {
        $in: [
          "NGO_ACCEPTED",
          "VOLUNTEER_MATCHING",
          "PARTIALLY_ASSIGNED",
          "FULLY_ASSIGNED",
          "IN_PROGRESS",
        ],
      },
    });
  }

  async claimComplaintForNgo(complaintId, ngoId) {
    return await Complaint.findOneAndUpdate(
      {
        _id: complaintId,
        status: "NGOS_NOTIFIED",
        acceptedNgoId: null,
      },
      {
        $set: {
          acceptedNgoId: ngoId,
          status: "NGO_ACCEPTED",
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  async assignOneVolunteer(complaintId, ngoId) {
    return await Complaint.findOneAndUpdate(
      {
        _id: complaintId,
        acceptedNgoId: ngoId,
        status: {
          $in: [
            "NGO_ACCEPTED",
            "VOLUNTEER_MATCHING",
            "PARTIALLY_ASSIGNED",
            "IN_PROGRESS",
          ],
        },
        $expr: {
          $lt: ["$assignedPeopleCount", "$requiredPeople"],
        },
      },
      [
        {
          $set: {
            assignedPeopleCount: {
              $add: ["$assignedPeopleCount", 1],
            },
          },
        },
        {
          $set: {
            updatedAt: "$$NOW",
            status: {
              $cond: [
                {
                  $gte: ["$assignedPeopleCount", "$requiredPeople"],
                },
                "FULLY_ASSIGNED",
                {
                  $cond: [
                    { $eq: ["$status", "IN_PROGRESS"] },
                    "IN_PROGRESS",
                    "PARTIALLY_ASSIGNED",
                  ],
                },
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        timestamps: false, // We set updatedAt manually in the pipeline above
        updatePipeline: true,
      },
    );
  }

  async markInProgress(complaintId, ngoId) {
    return await Complaint.findOneAndUpdate(
      {
        _id: complaintId,
        acceptedNgoId: ngoId,
        status: {
          $in: [
            "NGO_ACCEPTED",
            "VOLUNTEER_MATCHING",
            "PARTIALLY_ASSIGNED",
            "FULLY_ASSIGNED",
            "IN_PROGRESS",
          ],
        },
      },
      {
        $set: {
          status: "IN_PROGRESS",
        },
      },
      {
        returnDocument: "after",
      },
    );
  }

  async markResolvedIfReady(complaintId, ngoId) {
    return await Complaint.findOneAndUpdate(
      {
        _id: complaintId,
        acceptedNgoId: ngoId,
        status: {
          $in: ["PARTIALLY_ASSIGNED", "FULLY_ASSIGNED", "IN_PROGRESS"],
        },
        $expr: {
          $gte: ["$assignedPeopleCount", "$requiredPeople"],
        },
      },
      {
        $set: {
          status: "RESOLVED",
        },
      },
      {
        returnDocument: "after",
      },
    );
  }

  // Cases this NGO accepted or was offered. Never returns citizen text or tracking data.
  async listForNgo({ ngoId, offeredIds, status = null, limit }) {
    const filter = { $or: [{ acceptedNgoId: ngoId }, { _id: { $in: offeredIds } }] };
    if (status) {
      filter.status = status;
    }

    return await Complaint.find(filter)
      .select("category severity status locationHint requiredPeople assignedPeopleCount updatedAt")
      .sort({ updatedAt: -1, _id: -1 })
      .limit(limit)
      .lean();
  }

  // One case, only if this NGO accepted it or was offered it. Otherwise null.
  async findForNgo({ ngoId, offeredIds, complaintId }) {
    return await Complaint.findOne({
      _id: complaintId,
      $or: [{ acceptedNgoId: ngoId }, { _id: { $in: offeredIds } }],
    })
      .select("category severity status locationHint requiredPeople assignedPeopleCount updatedAt aiExtractedData.summary")
      .lean();
  }

  // Complaints received in a window, counted by status. Bounded by createdAt.
  async countByStatusBetween({ from, to }) {
    return await Complaint.aggregate([
      { $match: { createdAt: { $gte: from, $lt: to } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);
  }

  // Cases waiting in one of the given statuses whose last change is before the cutoff.
  async countStuckByStatus({ statuses, updatedBefore }) {
    return await Complaint.aggregate([
      { $match: { status: { $in: statuses }, updatedAt: { $lt: updatedBefore } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);
  }

  // Category and location pairs that recur in a window. Pairs seen fewer than minCount times are
  // dropped, so one report cannot be picked out of the summary.
  async topHotspotsBetween({ from, to, minCount, limit }) {
    return await Complaint.aggregate([
      { $match: { createdAt: { $gte: from, $lt: to }, locationHint: { $nin: [null, ""] } } },
      { $group: { _id: { category: "$category", locationHint: "$locationHint" }, count: { $sum: 1 } } },
      { $match: { count: { $gte: minCount } } },
      { $sort: { count: -1, "_id.category": 1, "_id.locationHint": 1 } },
      { $limit: limit },
    ]);
  }
}

export default new ComplaintRepository();
