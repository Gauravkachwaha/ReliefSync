import summaryService from "../services/summaryService.js";
import needRepository from "../repositories/needRepository.js";
import { AppError } from "../utils/AppError.js";

const generateSummary = async (req, res) => {
  const need = await needRepository.findById(req.body.needId, req.user.ngoId);

  if (!need) {
    throw AppError.notFound("Need not found");
  }

  const summary = await summaryService.createSummary(need);

  res.json({
    success: true,
    message: "Readable AI summary generated successfully",
    data: summary,
  });
};

export { generateSummary };
