import LabelEvent from "../models/LabelEvent.js";

class LabelEventRepository {
  async create(entry) {
    return await LabelEvent.create(entry);
  }
}

export default new LabelEventRepository();
