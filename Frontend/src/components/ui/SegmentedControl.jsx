import React from "react";

/** Single-choice control (status, mode). Exposed as a radio group for assistive tech. */
export function SegmentedControl({ value, onChange, options, label, className = "" }) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-2 ${className}`}>
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={[
              "flex-1 min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-1.5 px-3 whitespace-nowrap rounded-pill text-sm font-semibold border transition-colors",
              active ? "bg-ink border-ink text-canvas" : "bg-surface border-border-strong text-ink-secondary hover:text-ink hover:bg-surface-subtle",
            ].join(" ")}
          >
            {Icon && <Icon size={14} aria-hidden="true" />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedControl;
