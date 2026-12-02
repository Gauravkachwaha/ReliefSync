import assignmentService from "../services/assignmentService.js";

const createAssignment = async (req, res) => {
  const { needId, volunteerId } = req.body;

  const assignment = await assignmentService.createAssignment(
    needId,
    volunteerId,
    req.user.id,
    req.user.ngoId,
  );

  res.status(201).json({
    success: true,
    message: "Assignment created successfully",
    data: assignment,
  });
};

const getAllAssignments = async (req, res) => {
  const { items, pagination } = await assignmentService.getAssignmentPage(req.user.ngoId, req.validatedQuery);

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
  });
};

const updateAssignmentStatus = async (req, res) => {
  const assignment = await assignmentService.updateAssignmentStatus(
    req.params.id,
    req.user.ngoId,
    req.body.status,
    req.body.notes,
  );

  res.json({
    success: true,
    message: "Assignment status updated",
    data: assignment,
  });
};

export { createAssignment, getAllAssignments, updateAssignmentStatus };
