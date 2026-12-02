import { z } from "zod";

import { idParams } from "./common.js";

export const needIdParams = idParams("id");
export const matchingNeedParams = idParams("needId");

export const generateSummaryBody = z.object({
  needId: z
    .string({ error: "needId is required" })
    .regex(/^[a-f\d]{24}$/i, { error: "needId must be a valid id" }),
});
