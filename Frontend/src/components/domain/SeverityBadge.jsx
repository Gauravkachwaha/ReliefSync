import React from "react";
import { AlertOctagon, AlertTriangle, Info, Minus } from "lucide-react";
import Badge from "../ui/Badge";
import { SEVERITY, normalizeSeverity } from "../../utils/severity";

const ICONS = { CRITICAL: AlertOctagon, HIGH: AlertTriangle, MEDIUM: Info, LOW: Minus };

/** Severity as colour + icon + text. Renders nothing for an unknown value. */
export function SeverityBadge({ severity, className = "" }) {
  const key = normalizeSeverity(severity);
  if (!key) return null;

  return <Badge tone={SEVERITY[key].tone} label={SEVERITY[key].label} icon={ICONS[key]} className={className} />;
}

export default SeverityBadge;
