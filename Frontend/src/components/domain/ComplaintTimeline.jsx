import React from "react";
import { Timeline } from "../ui";
import { stepsForStatus } from "../../utils/complaintStages";

/** The citizen's case progress, mirroring the real Complaint.status lifecycle. */
export function ComplaintTimeline({ status, className = "" }) {
  return <Timeline steps={stepsForStatus(status)} className={className} />;
}

export default ComplaintTimeline;
