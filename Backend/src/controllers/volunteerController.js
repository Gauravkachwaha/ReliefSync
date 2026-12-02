import volunteerService from "../services/volunteerService.js";
import { AppError } from "../utils/AppError.js";

// Role checks live on the routes (requireRole) and run before validation.

const createVolunteer = async (req, res) => {
  const volunteer = await volunteerService.createVolunteer(req.body, req.user.ngoId);

  res.status(201).json({
    success: true,
    message: "Volunteer created successfully",
    data: volunteer,
  });
};

const createVolunteerLoginAccount = async (req, res) => {
  const result = await volunteerService.createVolunteerLoginAccount(
    req.params.id,
    req.user.ngoId,
    req.body.password,
  );

  res.status(201).json({
    success: true,
    message: "Volunteer login account created successfully",
    data: {
      volunteer: result.volunteer,
      user: result.user,
    },
  });
};

const getAllVolunteers = async (req, res) => {
  const { items, pagination } = await volunteerService.getVolunteerPage(req.user.ngoId, req.validatedQuery);

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

const getMyVolunteerProfile = async (req, res) => {
  const volunteer = await volunteerService.getVolunteerByUserId(req.user.id, req.user.ngoId);

  res.json({
    success: true,
    data: volunteer,
  });
};

const updateMyAvailability = async (req, res) => {
  const volunteer = await volunteerService.updateMyAvailability(
    req.user.id,
    req.user.ngoId,
    req.body.availability,
  );

  res.json({
    success: true,
    message: "Availability updated successfully",
    data: volunteer,
  });
};

const getVolunteerById = async (req, res) => {
  // Volunteers can only access their own profile
  if (req.user.role === "volunteer") {
    const ownVolunteer = await volunteerService.getVolunteerByUserId(req.user.id, req.user.ngoId);

    if (String(ownVolunteer._id) !== req.params.id) {
      throw AppError.forbidden("Volunteers can view only their own profile");
    }

    return res.json({
      success: true,
      data: ownVolunteer,
    });
  }

  // Admins can access any volunteer in their NGO
  const volunteer = await volunteerService.getVolunteerById(req.params.id, req.user.ngoId);

  res.json({
    success: true,
    data: volunteer,
  });
};

const updateMyNotificationPreferences = async (req, res) => {
  const volunteer = await volunteerService.updateMyNotificationPreferences(req.user.id, req.user.ngoId, req.body);

  res.json({
    success: true,
    message: req.body.sms ? "SMS alerts turned on" : "SMS alerts turned off",
    data: volunteer,
  });
};

const updateVolunteer = async (req, res) => {
  const volunteer = await volunteerService.updateVolunteer(req.params.id, req.user.ngoId, req.body);

  res.json({
    success: true,
    message: "Volunteer updated successfully",
    data: volunteer,
  });
};

export {
  createVolunteer,
  createVolunteerLoginAccount,
  getAllVolunteers,
  getMyVolunteerProfile,
  getVolunteerById,
  updateMyAvailability,
  updateMyNotificationPreferences,
  updateVolunteer,
};
