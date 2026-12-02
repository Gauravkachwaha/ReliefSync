import { z } from "zod";

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 100;

// Shared query schema for list endpoints. Unknown/over-large values are
// rejected (400) rather than silently clamped, so clients notice mistakes.
export const paginationQuery = z.object({
  page: z.coerce
    .number({ error: "page must be a whole number of at least 1" })
    .int({ error: "page must be a whole number of at least 1" })
    .min(1, { error: "page must be a whole number of at least 1" })
    .default(1),
  limit: z.coerce
    .number({ error: `limit must be a whole number from 1 to ${MAX_LIMIT}` })
    .int({ error: `limit must be a whole number from 1 to ${MAX_LIMIT}` })
    .min(1, { error: `limit must be a whole number from 1 to ${MAX_LIMIT}` })
    .max(MAX_LIMIT, { error: `limit must be a whole number from 1 to ${MAX_LIMIT}` })
    .default(DEFAULT_LIMIT),
});

// Stable ordering: newest first, with _id as the tie-breaker so rows that share
// a timestamp can never repeat or disappear between pages.
export const STABLE_SORT = Object.freeze({ createdAt: -1, _id: -1 });

export const buildPagination = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
  hasMore: page * limit < total,
});

// Runs a find query and a count with the same filter and returns
// { items, pagination }. `configure` can add select/populate/lean to the query.
export const paginate = async (model, filter, { page, limit, sort = STABLE_SORT, configure = (query) => query }) => {
  const [items, total] = await Promise.all([
    configure(model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit)),
    model.countDocuments(filter),
  ]);

  return { items, pagination: buildPagination({ page, limit, total }) };
};
