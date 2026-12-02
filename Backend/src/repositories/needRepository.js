import Need from "../models/Need.js";
import { paginate } from "../utils/pagination.js";

class NeedRepository {
  async create(needData) {
    return await Need.create(needData);
  }

  async findPageByNgoId(ngoId, { page, limit, status, priority }) {
    const filter = { ngoId };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    return paginate(Need, filter, { page, limit });
  }

  async findByNgoId(ngoId) {
    return await Need.find({ ngoId }).sort({ createdAt: -1 });
  }

  async findById(id, ngoId) {
    return await Need.findOne({ _id: id, ngoId });
  }

  // New method - used when assignment is completed
  async updateStatus(id, ngoId, status) {
    return await Need.findOneAndUpdate(
      { _id: id, ngoId },
      { status },
      { returnDocument: "after" },
    );
  }
}

export default new NeedRepository();
