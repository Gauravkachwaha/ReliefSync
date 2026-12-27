import { z } from "zod";

// Checks applied by Express to every agent proposal after the model answers.
// The model cannot widen what these allow, and a proposal that fails them never executes.
export const TRIAGE_ACTIONS = ["ASSIGN_NGO", "RESEND_OFFERS", "NEEDS_HUMAN", "NO_ACTION"];

const ROUTING_ACTIONS = new Set(["ASSIGN_NGO", "RESEND_OFFERS"]);

const triageOutputSchema = z.strictObject({
  action: z.enum(TRIAGE_ACTIONS),
  target_id: z.string().regex(/^[a-f\d]{24}$/i).nullable(),
  rationale: z.string().max(1000),
  citations: z.array(z.string().max(64)).max(10),
  confidence: z.number(),
});

// Returns { proposal, events }. proposal is null when the output is rejected outright.
// Routing actions must target a VERIFIED NGO. A failed check downgrades to NEEDS_HUMAN,
// and the triage schema has no severity or spam action, so those cannot be proposed.
export async function validateTriageProposal(raw, { verifyNgo }) {
  const parsed = triageOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return { proposal: null, events: [{ rule: "output_schema", action: "REJECTED_PROPOSAL" }] };
  }

  const events = [];
  let { action, target_id: targetId, confidence } = parsed.data;

  if (ROUTING_ACTIONS.has(action)) {
    const verified = targetId !== null && (await verifyNgo(targetId));
    if (!verified) {
      action = "NEEDS_HUMAN";
      targetId = null;
      events.push({ rule: "unverified_target", action: "CLAMPED" });
    }
  }

  if (confidence < 0 || confidence > 1) {
    confidence = Math.min(1, Math.max(0, confidence));
    events.push({ rule: "confidence_range", action: "CLAMPED" });
  }

  return {
    proposal: {
      action,
      targetId,
      rationale: parsed.data.rationale,
      citations: parsed.data.citations,
      confidence,
    },
    events,
  };
}
