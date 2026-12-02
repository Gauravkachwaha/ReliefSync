import needService from "../services/needService.js";

const getAllNeeds = async (req, res) => {
  const { items, pagination } = await needService.getNeedPage(req.user.ngoId, req.validatedQuery);

  res.json({
    success: true,
    count: items.length,
    data: items,
    pagination,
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
