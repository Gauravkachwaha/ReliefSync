// Citizen-facing view of the Complaint.status state machine (see README).
// Main path first; the side states are explained, not drawn as steps.

export const MAIN_STAGES = [
  { key: "SUBMITTED", label: "Report received", statuses: ["SUBMITTED"] },
  { key: "PROCESSING", label: "Being checked and sorted", statuses: ["PROCESSING", "READY_FOR_ROUTING"] },
  { key: "NGOS_NOTIFIED", label: "Sent to verified NGOs", statuses: ["NGOS_NOTIFIED"] },
  { key: "NGO_ACCEPTED", label: "An NGO accepted your case", statuses: ["NGO_ACCEPTED"] },
  { key: "VOLUNTEERS", label: "Volunteers being assigned", statuses: ["VOLUNTEER_MATCHING", "PARTIALLY_ASSIGNED", "FULLY_ASSIGNED"] },
  { key: "IN_PROGRESS", label: "Help is in progress", statuses: ["IN_PROGRESS"] },
  { key: "RESOLVED", label: "Resolved", statuses: ["RESOLVED"] },
];

// Where the case is held up, and what the person should know.
export const SIDE_STATES = {
  NEEDS_CLARIFICATION: { tone: "warning", stage: "PROCESSING", title: "We need a little more detail", body: "Answer the questions below so we can send your report to the right NGO." },
  REVIEW_REQUIRED: { tone: "warning", stage: "PROCESSING", title: "A person is reviewing your report", body: "This is a normal safety check. Your report is saved and nothing needs to be done." },
  BLOCKED: { tone: "error", stage: "PROCESSING", blocked: true, title: "Your report could not be processed", body: "It was stopped by our safety checks. If this is a real emergency, please contact your local emergency services directly." },
  REJECTED_AS_SPAM: { tone: "error", stage: "PROCESSING", blocked: true, title: "Your report was not accepted", body: "A reviewer decided it is not a request for help. If this is a mistake, file a new report with more detail." },
  DUPLICATE: { tone: "info", stage: "PROCESSING", title: "This matches a report we already have", body: "We linked it to the earlier report so responders are not alerted twice." },
  CANCELLED: { tone: "info", stage: "SUBMITTED", blocked: true, title: "This report was cancelled", body: "No further action will be taken on it." },
};

/** Steps for <Timeline>, derived from the real status. Unknown statuses fall back to "received". */
export const stepsForStatus = (status) => {
  const side = SIDE_STATES[status];
  const currentKey = side ? side.stage : MAIN_STAGES.find((stage) => stage.statuses.includes(status))?.key || "SUBMITTED";
  const currentIndex = MAIN_STAGES.findIndex((stage) => stage.key === currentKey);

  return MAIN_STAGES.map((stage, index) => {
    let state = "upcoming";
    if (index < currentIndex) state = "done";
    else if (index === currentIndex) state = status === "RESOLVED" ? "done" : side?.blocked ? "blocked" : "current";
    return { key: stage.key, label: stage.label, state };
  });
};

const SIDE_LABEL = {
  NEEDS_CLARIFICATION: "More detail needed",
  REVIEW_REQUIRED: "Under review",
  BLOCKED: "Not processed",
  REJECTED_AS_SPAM: "Not accepted",
  DUPLICATE: "Matched to an earlier report",
  CANCELLED: "Cancelled",
};

/** Short plain-language status for a citizen (never the internal enum name). */
export const citizenStatusLabel = (status) =>
  SIDE_LABEL[status] || MAIN_STAGES.find((stage) => stage.statuses.includes(status))?.label || "Received";
