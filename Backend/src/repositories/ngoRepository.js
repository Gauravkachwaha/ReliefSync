import NGO from "../models/NGO.js";
import { paginate } from "../utils/pagination.js";

class NgoRepository {
  async create(ngoData) {
    return await NGO.create(ngoData);
  }

  async deleteById(id) {
    return await NGO.findByIdAndDelete(id);
  }

  async findById(id) {
    return await NGO.findById(id);
  }

  async findByEmail(email) {
    // The schema stores emails lowercased, so look them up the same way.
    return await NGO.findOne({ email: String(email).toLowerCase() });
  }

  async updateById(id, updateData) {
    return await NGO.findByIdAndUpdate(id, updateData, {
      returnDocument: "after",
      runValidators: true,
    });
  }

  async findPageByVerificationStatus(verificationStatus, { page, limit }) {
    return paginate(NGO, { verificationStatus }, { page, limit });
  }

  async findByVerificationStatus(verificationStatus) {
    return await NGO.find({ verificationStatus }).sort({
      createdAt: -1,
    });
  }

  // Only verified NGOs with the required help category can enter routing.
  // Service-area names of VERIFIED NGOs only. Public data: names, not NGO records.
  async findVerifiedServiceAreas() {
    return await NGO.distinct("serviceAreas", { verificationStatus: "VERIFIED" });
  }

  async findVerifiedByCategory(category) {
    return await NGO.find({
      verificationStatus: "VERIFIED",
      supportedCategories: category,
    });
  }
}

export default new NgoRepository();
