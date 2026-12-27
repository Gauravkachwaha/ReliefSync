import ModelHealthSnapshot from "../models/ModelHealthSnapshot.js";

const DUPLICATE_KEY = 11000;

class ModelHealthSnapshotRepository {
  async findByWindowKey(windowKey) {
    return await ModelHealthSnapshot.findOne({ windowKey }).lean();
  }

  // The most recent snapshot that ended at or before the given instant, used as the PSI baseline.
  async findLatestBefore(instant) {
    return await ModelHealthSnapshot.findOne({ windowEnd: { $lte: instant } })
      .sort({ windowEnd: -1 })
      .lean();
  }

  // Idempotent: a second write for the same window returns the stored row with created false.
  async createIfAbsent(snapshot) {
    const existing = await this.findByWindowKey(snapshot.windowKey);
    if (existing) {
      return { snapshot: existing, created: false };
    }

    try {
      const created = await ModelHealthSnapshot.create(snapshot);
      return { snapshot: created.toObject(), created: true };
    } catch (error) {
      if (error?.code === DUPLICATE_KEY) {
        return { snapshot: await this.findByWindowKey(snapshot.windowKey), created: false };
      }
      throw error;
    }
  }

  async listRecent(limit) {
    return await ModelHealthSnapshot.find().sort({ windowEnd: -1 }).limit(limit).lean();
  }
}

export default new ModelHealthSnapshotRepository();
