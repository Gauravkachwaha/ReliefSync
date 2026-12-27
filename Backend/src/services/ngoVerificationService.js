import ngoRepository from "../repositories/ngoRepository.js";
import ngoCaseOfferRepository from "../repositories/ngoCaseOfferRepository.js";
import ngoRedispatchService from "./ngoRedispatchService.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";

class NgoVerificationService {
  // Anything other than VERIFIED stops the NGO from routing: its open offers are
  // cancelled and each affected case is offered to the next wave without it.
  async setStatus(ngoId, verificationStatus) {
    const ngo = await ngoRepository.updateById(ngoId, { verificationStatus });

    if (!ngo) {
      throw AppError.notFound("NGO not found");
    }

    if (verificationStatus === "VERIFIED") {
      return ngo;
    }

    const complaintIds = await ngoCaseOfferRepository.cancelPendingForNgo(ngoId);

    for (const complaintId of complaintIds) {
      try {
        await ngoRedispatchService.dispatchNextNgoWave({
          complaintId,
          trigger: "NGO_STATUS_CHANGED",
        });
      } catch (error) {
        // The verification change is already saved; a failed redispatch is logged, not rolled back.
        logger.error(
          { err: error.message },
          `❌ Redispatch failed after NGO ${ngoId} lost verification for complaint ${complaintId}`,
        );
      }
    }

    return ngo;
  }
}

export default new NgoVerificationService();
