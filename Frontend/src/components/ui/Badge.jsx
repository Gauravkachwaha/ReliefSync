import React from "react";
import { toneForStatus, humanizeStatus } from "../../utils/severity";

const TONE_CLASSES = {
  critical: "bg-critical-bg text-critical border-critical/25",
  high: "bg-high-bg text-high border-high/25",
  medium: "bg-medium-bg text-medium border-medium/25",
  success: "bg-success-bg text-success border-success/25",
  low: "bg-surface-subtle text-ink-secondary border-border",
};

/** Generic status pill. Colour comes from the shared mapping; the text label always carries the meaning. */
export default function Badge({ status, label, tone: toneOverride, icon: Icon, className = "" }) {
  const tone = toneOverride || toneForStatus(status);

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-xs font-semibold whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {Icon && <Icon size={12} aria-hidden="true" />}
      {label || humanizeStatus(status)}
    </span>
  );
}
