import React from "react";

/** Label/value pairs as a description list. Long values wrap instead of overflowing. */
export function KeyValue({ items, columns = 1, className = "" }) {
  const grid = columns === 2 ? "sm:grid-cols-2" : "";

  return (
    <dl className={`grid grid-cols-1 gap-x-8 gap-y-3 ${grid} ${className}`}>
      {items
        .filter((item) => item.value !== undefined && item.value !== null && item.value !== "")
        .map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="eyebrow">{item.label}</dt>
            <dd className={`text-sm text-ink mt-0.5 break-words ${item.mono ? "font-mono" : ""}`}>{item.value}</dd>
          </div>
        ))}
    </dl>
  );
}

export default KeyValue;
