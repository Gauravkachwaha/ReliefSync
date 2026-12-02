import { z } from "zod";

import { paginationQuery } from "../utils/pagination.js";
import { idParams, requiredText } from "./common.js";

export const reportIdParams = idParams("id");

const REPORT_TEXT_MAX = 20000;

// `rawText` is the canonical field; `text` is accepted for older clients.
export const textReportBody = z
  .object({
    title: requiredText(200, "Title"),
    rawText: z.string().max(REPORT_TEXT_MAX).optional().catch(undefined),
    text: z.string().max(REPORT_TEXT_MAX).optional().catch(undefined),
  })
  .transform(({ title, rawText, text }) => ({ title, rawText: rawText || text }))
  .refine((body) => Boolean(body.rawText && body.rawText.trim()), {
    error: "Title and description content (text) are required",
    path: ["rawText"],
  });

export const pdfReportBody = z.object({
  title: requiredText(200, "Title"),
});

export const reportListQuery = paginationQuery;
