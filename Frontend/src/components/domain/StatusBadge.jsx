import React from "react";
import Badge from "../ui/Badge";

/** Workflow status (complaint, offer, assignment, verification, ...). */
export function StatusBadge({ status, className = "" }) {
  if (!status) return null;
  return <Badge status={status} className={className} />;
}

export default StatusBadge;
