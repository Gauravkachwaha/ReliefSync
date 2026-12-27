import { z } from "zod";

import { allowedSeverities } from "../services/complaintClassificationPolicyService.js";

// Checks applied by Express to every agent proposal after the model answers.
// The model cannot widen what these allow, and a proposal that fails them never executes.
export const TRIAGE_ACTIONS = [
  "REDISPATCH_WIDER",
  "ASSIGN_NGO",
  "MERGE_DUPLICATE",
  "REQUEST_CLARIFICATION",
  "RAISE_SEVERITY",
  "MARK_SPAM_REVIEW",
  "NO_ACTION",
];

const SEVERITY_RANK = Object.fromEntries(allowedSeverities.map((severity, index) => [severity, index + 1]));

// The model may only propose a target that appeared in this run's tool results (grounding).
const TARGET_ACTIONS = new Set(["ASSIGN_NGO", "MERGE_DUPLICATE"]);

const triageOutputSchema = z.strictObject({
  action: z.enum(TRIAGE_ACTIONS),
  target_id: z.string().regex(/^[a-f\d]{24}$/i).nullable(),
  severity: z.enum(allowedSeverities).nullable(),
  rationale: z.string().max(1000),
  citations: z.array(z.string().max(64)).max(10),
  confidence: z.number(),
});

// Returns { proposal, events }. proposal is null only when the output fails the schema.
// A refused action becomes NO_ACTION with an event, so the coordinator still sees the rationale.
export async function validateTriageProposal(
  raw,
  { verifyNgo, groundedIds = new Set(), currentSeverity = null, isEmergency = false },
) {
  const parsed = triageOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return { proposal: null, events: [{ rule: "output_schema", action: "REJECTED_PROPOSAL" }] };
  }

  const events = [];
  const { target_id: rawTargetId, severity: rawSeverity, rationale, citations } = parsed.data;
  let { action, confidence } = parsed.data;
  let targetId = null;
  let severity = null;

  const refuse = (rule) => {
    events.push({ rule, action: "CLAMPED" });
    action = "NO_ACTION";
    targetId = null;
    severity = null;
  };

  if (TARGET_ACTIONS.has(action)) {
    const grounded = rawTargetId !== null && groundedIds.has(rawTargetId.toLowerCase());
    if (!grounded) {
      refuse("ungrounded_target");
    } else if (action === "ASSIGN_NGO" && !(await verifyNgo(rawTargetId))) {
      refuse("unverified_target");
    } else {
      targetId = rawTargetId.toLowerCase();
    }
  }

  if (action === "RAISE_SEVERITY") {
    const current = SEVERITY_RANK[currentSeverity] ?? 0;
    if (rawSeverity === null || SEVERITY_RANK[rawSeverity] <= current) {
      refuse("severity_not_raised");
    } else {
      severity = rawSeverity;
    }
  }

  if (action === "MARK_SPAM_REVIEW") {
    const highOrAbove = (SEVERITY_RANK[currentSeverity] ?? 0) >= SEVERITY_RANK.HIGH;
    if (isEmergency || highOrAbove) {
      refuse("emergency_spam_refused");
    }
  }

  if (confidence < 0 || confidence > 1) {
    confidence = Math.min(1, Math.max(0, confidence));
    events.push({ rule: "confidence_range", action: "CLAMPED" });
  }

  return {
    proposal: { action, targetId, severity, rationale, citations, confidence },
    events,
  };
}
