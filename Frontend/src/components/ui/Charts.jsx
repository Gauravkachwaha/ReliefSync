import React from "react";

const BAR_TONE = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-ink-muted",
  default: "bg-accent-600",
};

/**
 * Horizontal bars as plain HTML: each bar is a labelled row with its number, so
 * the chart is readable without sight and without any chart library.
 * items: [{ label, value, tone? }]
 */
export function BarChart({ items, label, className = "" }) {
  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <ul aria-label={label} className={`flex flex-col gap-2 ${className}`}>
      {items.map((item) => (
        <li key={item.label} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="text-ink-secondary">{item.label}</span>
          <span className="h-2.5 rounded-full bg-surface-subtle" aria-hidden="true">
            <span className={`block h-full rounded-full ${BAR_TONE[item.tone] || BAR_TONE.default}`} style={{ width: `${(item.value / max) * 100}%`, minWidth: item.value > 0 ? "0.5rem" : 0 }} />
          </span>
          <span className="text-right font-medium tabular">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A small trend line. `points` is [{ label, value }]; `summary` is the text
 * alternative (for example "Offers per day, last 7 days: 3, 5, 2 ...").
 */
export function Sparkline({ points, summary, width = 160, height = 40, className = "" }) {
  const values = points.map((p) => p.value);
  const max = Math.max(1, ...values);
  const step = points.length > 1 ? width / (points.length - 1) : 0;
  const coords = points.map((p, i) => [points.length > 1 ? i * step : width / 2, height - 4 - (p.value / max) * (height - 8)]);
  const path = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1];

  return (
    <svg role="img" aria-label={summary} viewBox={`0 0 ${width} ${height}`} className={`h-10 w-40 ${className}`}>
      <title>{summary}</title>
      {points.length > 1 && <path d={path} fill="none" stroke="var(--color-accent-600)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {last && <circle cx={last[0]} cy={last[1]} r="3" fill="var(--color-accent-600)" />}
    </svg>
  );
}
