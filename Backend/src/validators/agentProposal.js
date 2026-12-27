import { z } from "zod";

import { idParams } from "./common.js";

export const escalationProposalParams = idParams("escalationId");

export const proposalDecisionParams = idParams("escalationId", "proposalId");

export const proposalDecisionBody = z.strictObject({
  decision: z.enum(["APPROVE", "REJECT"], { error: "decision must be APPROVE or REJECT" }),
  note: z
    .string({ error: "note must be text" })
    .trim()
    .max(500, { error: "note cannot exceed 500 characters" })
    .optional(),
});
