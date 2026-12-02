import matchingService from "../services/matchingService.js";
import needRepository from "../repositories/needRepository.js";
import { AppError } from "../utils/AppError.js";

const getRecommendedVolunteers = async (req, res) => {
  // Scoped by ngoId in the query itself, so another NGO's need is a 404.
  const need = await needRepository.findById(req.params.needId, req.user.ngoId);

  if (!need) {
    throw AppError.notFound("Need not found");
  }

  const recommendations = await matchingService.findBestMatches(need, 5);

  res.json({
    success: true,
    needId: need._id,
    needTitle: need.title,
    priority: need.priority,
    recommendations,
  });
};

export { getRecommendedVolunteers };
