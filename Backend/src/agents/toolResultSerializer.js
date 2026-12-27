import { redactPii } from "../utils/piiRedaction.js";

// Tool results go back to the model, so they are redacted and bounded before they leave Express.
export const MAX_TOOL_RESULT_CHARS = 4000;
const MAX_DEPTH = 6;

// Exact ObjectId strings are identifiers, not personal data. Redacting their digit runs would
// stop the model from quoting an ID that the server then needs for grounding.
const OBJECT_ID = /^[a-f\d]{24}$/i;

function redactDeep(value, depth = 0) {
  if (depth > MAX_DEPTH) {
    return null;
  }

  if (typeof value === "string") {
    return OBJECT_ID.test(value) ? value : redactPii(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item, depth + 1));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redactDeep(item, depth + 1)]),
    );
  }

  return value;
}

export function serializeToolResult(value) {
  const json = JSON.stringify(redactDeep(value)) ?? "null";

  if (json.length > MAX_TOOL_RESULT_CHARS) {
    return JSON.stringify({ truncated: true });
  }

  return json;
}
