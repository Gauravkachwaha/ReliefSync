import React from "react";
import { Check, Circle, XCircle } from "lucide-react";

const DOT = {
  done: "bg-success text-white border-success",
  current: "bg-accent-600 text-white border-accent-600",
  upcoming: "bg-surface text-ink-muted border-border-strong",
  blocked: "bg-critical text-white border-critical",
};

/**
 * Vertical status timeline.
 * steps: [{ key, label, description?, time?, state: "done" | "current" | "upcoming" | "blocked" }]
 * The current step carries aria-current="step".
 */
export function Timeline({ steps, className = "" }) {
  return (
    <ol className={`relative ${className}`}>
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const Icon = step.state === "done" ? Check : step.state === "blocked" ? XCircle : Circle;

        return (
          <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-7 bottom-0 w-px ${step.state === "done" ? "bg-success" : "bg-border-strong"}`}
              />
            )}
            <span className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${DOT[step.state] || DOT.upcoming}`}>
              <Icon size={step.state === "current" ? 8 : 14} aria-hidden="true" fill={step.state === "current" ? "currentColor" : "none"} />
            </span>
            <div className="min-w-0 pt-0.5">
              <div className={`text-sm ${step.state === "current" ? "font-semibold text-ink" : step.state === "upcoming" ? "text-ink-muted" : "font-medium text-ink"}`}>
                {step.label}
                <span className="sr-only">
                  {step.state === "done" ? " (completed)" : step.state === "current" ? " (current step)" : step.state === "blocked" ? " (stopped)" : " (not yet)"}
                </span>
              </div>
              {step.description && <p className="text-sm text-ink-secondary mt-0.5">{step.description}</p>}
              {step.time && <p className="text-xs text-ink-muted font-mono mt-0.5">{step.time}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default Timeline;
