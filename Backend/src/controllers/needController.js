import needService from "../services/needService.js";

const getAllNeeds = async (req, res) => {
  const needs = await needService.getAllNeeds(req.user.ngoId);

  res.json({
    success: true,
    count: needs.length,
    data: needs,
  });
};

const getNeedById = async (req, res) => {
  const need = await needService.getNeedById(req.params.id, req.user.ngoId);

  res.json({
    success: true,
    data: need,
  });
};

export { getAllNeeds, getNeedById };
