import { z } from "zod";

import { paginationQuery } from "../utils/pagination.js";
import { idParams } from "./common.js";

export const needIdParams = idParams("id");
export const matchingNeedParams = idParams("needId");

export const generateSummaryBody = z.object({
  needId: z
    .string({ error: "needId is required" })
    .regex(/^[a-f\d]{24}$/i, { error: "needId must be a valid id" }),
});

export const needListQuery = paginationQuery.extend({
  status: z.enum(["pending", "completed"], { error: "status must be pending or completed" }).optional(),
  priority: z.enum(["low", "medium", "high", "critical"], { error: "priority must be low, medium, high or critical" }).optional(),
});
