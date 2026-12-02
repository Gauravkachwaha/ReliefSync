import volunteerAssignmentService from "../services/volunteerAssignmentService.js";

// The volunteer role guard and input validation are handled by the route.

const getMyAssignments = async (req, res) => {
  const assignments = await volunteerAssignmentService.getMyAssignments(
    req.user.id,
    req.user.ngoId,
    req.validatedQuery.status,
  );

  res.json({
    success: true,
    count: assignments.length,
    data: assignments,
  });
};

const updateMyAssignmentProgress = async (req, res) => {
  const result = await volunteerAssignmentService.updateMyAssignmentProgress({
    assignmentId: req.params.assignmentId,
    userId: req.user.id,
    ngoId: req.user.ngoId,
    status: req.body.status,
    message: req.body.message,
  });

  res.json({
    success: true,
    message: result.complaintResolved
      ? "Assignment completed and the complaint is now resolved."
      : "Assignment progress updated successfully.",
    data: {
      assignment: result.assignment,
      complaint: result.complaint
        ? {
            complaintId: result.complaint.complaintId,
            status: result.complaint.status,
            requiredPeople: result.complaint.requiredPeople,
            assignedPeopleCount: result.complaint.assignedPeopleCount,
          }
        : null,
      workloadReleased: result.workloadReleased,
      complaintResolved: result.complaintResolved,
    },
  });
};

export { getMyAssignments, updateMyAssignmentProgress };
