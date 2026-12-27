import Volunteer from "../models/Volunteer.js";
import { paginate } from "../utils/pagination.js";

class VolunteerRepository {
  async create(volunteerData) {
    return await Volunteer.create(volunteerData);
  }

  // Paginated, filterable roster. ngoId is always part of the filter.
  async findPageByNgoId(ngoId, { page, limit, availability, verificationStatus, q, skill }) {
    const filter = { ngoId, isActive: true };

    if (availability) filter.availability = availability;
    if (verificationStatus) filter.verificationStatus = verificationStatus;
    if (skill) filter.skills = skill;

    if (q) {
      const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: pattern }, { email: pattern }, { location: pattern }];
    }

    return paginate(Volunteer, filter, { page, limit, configure: (query) => query.lean() });
  }

  async findByNgoId(ngoId) {
    return await Volunteer.find({
      ngoId,
      isActive: true,
    }).sort({
      createdAt: -1,
    });
  }

  async findById(id, ngoId) {
    return await Volunteer.findOne({
      _id: id,
      ngoId,
      isActive: true,
    });
  }

  async findByEmail(email) {
    return await Volunteer.findOne({
      email: String(email).toLowerCase(),
    });
  }

  async findByUserId(userId, ngoId) {
    return await Volunteer.findOne({
      userId,
      ngoId,
      isActive: true,
    });
  }

  async findEligibleForMatching(ngoId) {
    return await Volunteer.find({
      ngoId,
      isActive: true,
      verificationStatus: "VERIFIED",
      availability: "available",
      userId: { $ne: null },
      $expr: {
        $lt: ["$currentActiveAssignments", "$maxActiveAssignments"],
      },
    });
  }

  async claimWorkloadSlot(id, ngoId) {
    return await Volunteer.findOneAndUpdate(
      {
        _id: id,
        ngoId,
        isActive: true,
        verificationStatus: "VERIFIED",
        availability: "available",
        $expr: {
          $lt: ["$currentActiveAssignments", "$maxActiveAssignments"],
        },
      },
      [
        {
          $set: {
            currentActiveAssignments: {
              $add: ["$currentActiveAssignments", 1],
            },
          },
        },
        {
          $set: {
            availability: {
              $cond: [
                {
                  $gte: ["$currentActiveAssignments", "$maxActiveAssignments"],
                },
                "on_assignment",
                "available",
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        updatePipeline: true,
      },
    );
  }

  // This releases exactly one workload slot after completion.
  // Offline or busy volunteers remain offline/busy.
  async releaseWorkloadSlot(id, ngoId) {
    return await Volunteer.findOneAndUpdate(
      {
        _id: id,
        ngoId,
        currentActiveAssignments: { $gt: 0 },
      },
      [
        {
          $set: {
            currentActiveAssignments: {
              $max: [
                0,
                {
                  $subtract: [
                    {
                      $ifNull: ["$currentActiveAssignments", 0],
                    },
                    1,
                  ],
                },
              ],
            },
          },
        },
        {
          $set: {
            availability: {
              $cond: [
                {
                  $in: ["$availability", ["offline", "busy"]],
                },
                "$availability",
                {
                  $cond: [
                    {
                      $gte: [
                        "$currentActiveAssignments",
                        "$maxActiveAssignments",
                      ],
                    },
                    "on_assignment",
                    "available",
                  ],
                },
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        updatePipeline: true,
      },
    );
  }

  async update(id, ngoId, updateData) {
    return await Volunteer.findOneAndUpdate(
      {
        _id: id,
        ngoId,
        isActive: true,
      },
      updateData,
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
  }

  // Verified, active volunteers of one NGO. Only the fields the assistant needs; no contact details.
  async findActiveVerifiedForNgo({ ngoId, availability = null, skill = null, limit }) {
    const filter = { ngoId, verificationStatus: "VERIFIED", isActive: true };
    if (availability) {
      filter.availability = availability;
    }
    if (skill) {
      filter.skills = skill;
    }

    return await Volunteer.find(filter)
      .select("skills availability")
      .sort({ _id: 1 })
      .limit(limit)
      .lean();
  }
}

export default new VolunteerRepository();
