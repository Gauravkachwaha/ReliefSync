import React from "react";

/** Filter-style tabs with counts. Rendered as a toolbar of pressed-state buttons. */
export function Tabs({ value, onChange, options, counts = {}, label = "Filter" }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 rounded-pill bg-surface-subtle border border-border">
      {options.map((opt) => {
        const active = opt.value === value;
        const count = counts[opt.value];
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={[
              "min-h-10 px-4 rounded-pill text-sm font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5",
              active ? "bg-ink text-canvas" : "text-ink-secondary hover:text-ink",
            ].join(" ")}
          >
            {opt.label}
            {count !== undefined && (
              <span className={`text-xs px-1.5 rounded-full tabular ${active ? "bg-white/20" : "bg-border text-ink-secondary"}`}>{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
