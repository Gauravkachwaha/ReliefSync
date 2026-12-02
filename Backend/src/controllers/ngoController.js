import { toPoint } from "../utils/geo.js";
import ngoRepository from "../repositories/ngoRepository.js";
import ngoCaseOfferService from "../services/ngoCaseOfferService.js";
import { AppError } from "../utils/AppError.js";

const getMyNgoProfile = async (req, res) => {
  const ngo = await ngoRepository.findById(req.user.ngoId);

  if (!ngo) {
    throw AppError.notFound("NGO profile was not found");
  }

  res.json({
    success: true,
    data: ngo,
  });
};

const updateMyNgoProfile = async (req, res) => {
  const { supportedCategories, serviceAreas, capacityConfig, responseSlaMinutes, serviceCenter, serviceRadiusKm } = req.body;

  // Dotted keys update one nested field without replacing the whole object.
  const updateData = {};

  if (supportedCategories !== undefined) updateData.supportedCategories = supportedCategories;
  if (serviceAreas !== undefined) updateData.serviceAreas = serviceAreas;
  if (responseSlaMinutes !== undefined) updateData.responseSlaMinutes = responseSlaMinutes;

  if (serviceRadiusKm !== undefined) updateData.serviceRadiusKm = serviceRadiusKm;
  // null clears the centre; an object sets it. The radius is kept either way.
  if (serviceCenter === null) updateData.$unset = { serviceCenter: 1 };
  else if (serviceCenter) updateData.serviceCenter = toPoint(serviceCenter.latitude, serviceCenter.longitude);

  if (capacityConfig?.maxConcurrentCases !== undefined) {
    updateData["capacityConfig.maxConcurrentCases"] = capacityConfig.maxConcurrentCases;
  }

  if (capacityConfig?.autoDispatchEnabled !== undefined) {
    updateData["capacityConfig.autoDispatchEnabled"] = capacityConfig.autoDispatchEnabled;
  }

  const ngo = await ngoRepository.updateById(req.user.ngoId, updateData);

  if (!ngo) {
    throw AppError.notFound("NGO profile was not found");
  }

  res.json({
    success: true,
    message: "NGO routing profile updated successfully",
    data: ngo,
  });
};

const getIncomingCaseOffers = async (req, res) => {
  const offers = await ngoCaseOfferService.getIncomingOffers(req.user.ngoId, req.validatedQuery.status);

  res.json({
    success: true,
    count: offers.length,
    data: offers,
  });
};

const respondToCaseOffer = async (req, res) => {
  const result = await ngoCaseOfferService.respondToOffer({
    offerId: req.params.offerId,
    ngoId: req.user.ngoId,
    decision: req.body.decision,
  });

  res.json({
    success: true,
    message: result.message,
    data: {
      offer: result.offer,
      complaint: result.complaint
        ? {
            complaintId: result.complaint.complaintId,
            status: result.complaint.status,
            acceptedNgoId: result.complaint.acceptedNgoId,
          }
        : null,
    },
  });
};

export {
  getMyNgoProfile,
  updateMyNgoProfile,
  getIncomingCaseOffers,
  respondToCaseOffer,
};
