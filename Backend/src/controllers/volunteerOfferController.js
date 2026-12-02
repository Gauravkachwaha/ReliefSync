import volunteerMatchingService from "../services/volunteerMatchingService.js";
import volunteerOfferService from "../services/volunteerOfferService.js";

// Role checks and the status filter are handled by the route (requireRole, validate).

const getNgoVolunteerOffers = async (req, res) => {
  const offers = await volunteerMatchingService.getVolunteerOffersForNgo(
    req.user.ngoId,
    req.validatedQuery.status,
  );

  res.json({
    success: true,
    count: offers.length,
    data: offers,
  });
};

const getMyVolunteerOffers = async (req, res) => {
  const offers = await volunteerOfferService.getMyOffers(
    req.user.id,
    req.user.ngoId,
    req.validatedQuery.status,
  );

  res.json({
    success: true,
    count: offers.length,
    data: offers,
  });
};

const respondToVolunteerOffer = async (req, res) => {
  const result = await volunteerOfferService.respondToOffer({
    offerId: req.params.offerId,
    userId: req.user.id,
    ngoId: req.user.ngoId,
    decision: req.body.decision,
  });

  res.json({
    success: true,
    message: result.message,
    data: {
      offer: result.offer,
      assignment: result.assignment,
      complaint: result.complaint
        ? {
            complaintId: result.complaint.complaintId,
            status: result.complaint.status,
            requiredPeople: result.complaint.requiredPeople,
            assignedPeopleCount: result.complaint.assignedPeopleCount,
          }
        : null,
    },
  });
};

export { getNgoVolunteerOffers, getMyVolunteerOffers, respondToVolunteerOffer };
