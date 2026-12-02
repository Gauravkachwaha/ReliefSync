import assignmentRepository from "../repositories/assignmentRepository.js";
import volunteerRepository from "../repositories/volunteerRepository.js";
import emailService from "./emailService.js";
import { logger } from "../utils/logger.js";

// "completed" is deliberately absent: only the volunteer can confirm completion.
const NGO_SETTABLE_STATUSES = ["pending", "assigned", "travelling", "in_progress", "cancelled"];

class AssignmentService {
  async createAssignment(needId, volunteerId, assignedBy, ngoId) {
    const data = {
      needId,
      volunteerId,
      ngoId,
      assignedBy,
      status: "assigned",
    };
    const assignment = await assignmentRepository.create(data);

    // Change volunteer to 'on_assignment'
    try {
      await volunteerRepository.update(volunteerId, ngoId, {
        availability: "on_assignment",
      });
    } catch (err) {
      logger.error({ err: err.message }, "Failed to update volunteer status");
    }

    // Send email to volunteer
    try {
      const volunteer = await volunteerRepository.findById(volunteerId, ngoId);
      if (volunteer && volunteer.email) {
        await emailService.sendAssignmentAlert(
          volunteer.email,
          assignment.needId?.title || "New Task",
        );
      }
    } catch (err) {
      logger.error({ err: err.message }, "Failed to send assignment email");
    }

    return assignment;
  }

  async updateAssignmentStatus(id, ngoId, status, notes = "") {
    // Completion must be confirmed by the volunteer themselves, via
    // PATCH /api/volunteer-assignments/:id/progress — never set directly by
    // the NGO. This keeps "is this task actually done" consistent with the
    // complaint-driven assignment flow, where the NGO has no such override.
    if (status === "completed") {
      const error = new Error(
        "An assignment can only be marked completed by the volunteer confirming their own progress, not by the NGO directly.",
      );
      error.status = 400;
      throw error;
    }

    if (!NGO_SETTABLE_STATUSES.includes(status)) {
      const error = new Error(
        `status must be one of: ${NGO_SETTABLE_STATUSES.join(", ")}`,
      );
      error.status = 400;
      throw error;
    }

    const assignment = await assignmentRepository.updateStatus(
      id,
      ngoId,
      status,
      notes,
    );

    // The query is scoped to the caller's NGO, so another NGO's assignment
    // is indistinguishable from a missing one.
    if (!assignment) {
      const error = new Error("Assignment not found");
      error.status = 404;
      throw error;
    }

    return assignment;
  }

  async getAssignmentPage(ngoId, options) {
    return await assignmentRepository.findPageByNgoId(ngoId, options);
  }

  async getAllAssignments(ngoId) {
    return await assignmentRepository.findByNgoId(ngoId);
  }
}

export default new AssignmentService();
