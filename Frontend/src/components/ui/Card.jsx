import React from "react";

/**
 * A discrete, actionable object (an offer to accept, a task in progress).
 * Operational lists use DataTable or hairline lists instead; never nest cards.
 */
export function Card({ title, subtitle, action, className = "", as: Tag = "section", children, ...props }) {
  return (
    <Tag className={`bg-surface border border-border rounded-lg shadow-e1 p-5 sm:p-6 ${className}`} {...props}>
      {(title || subtitle || action) && (
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0">
            {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
            {subtitle && <p className="text-sm text-ink-secondary mt-1">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  );
}

const STAT_TONES = {
  default: "text-ink",
  critical: "text-critical",
  high: "text-high",
  success: "text-success",
};

/** A headline number. Serif tabular numerals; no watermark icon. */
export function StatCard({ label, value, hint, tone = "default", className = "" }) {
  return (
    <div className={`bg-surface border border-border rounded-lg p-4 sm:p-5 ${className}`}>
      <div className="eyebrow mb-2">{label}</div>
      <div className={`font-display text-4xl font-medium leading-none tabular ${STAT_TONES[tone] || STAT_TONES.default}`}>{value}</div>
      {hint && <div className="text-xs text-ink-muted mt-2">{hint}</div>}
    </div>
  );
}

export default Card;
