import LabelEvent from "../models/LabelEvent.js";

class LabelEventRepository {
  async create(entry) {
    return await LabelEvent.create(entry);
  }

  // Classification corrections made in a window, for the model-health correction rate.
  async countCorrectionsBetween({ from, to }) {
    return await LabelEvent.countDocuments({
      source: "CLASSIFICATION_CORRECTION",
      createdAt: { $gte: from, $lt: to },
    });
  }
}

export default new LabelEventRepository();
