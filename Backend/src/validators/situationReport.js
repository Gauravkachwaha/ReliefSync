import { z } from "zod";

import { objectId } from "./common.js";

export const situationReportParams = z.strictObject({
  id: objectId,
});
