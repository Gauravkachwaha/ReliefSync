import React from "react";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";

const ICONS = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info };
const TONE = {
  success: "border-l-success text-success",
  error: "border-l-critical text-critical",
  warning: "border-l-high text-high",
  info: "border-l-medium text-medium",
};

/**
 * Toasts are announced to screen readers: the container is a polite live
 * region, and errors use role="alert" so they interrupt.
 */
export function ToastViewport({ toasts, dismiss }) {
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="fixed inset-x-4 bottom-4 sm:inset-x-auto sm:right-5 sm:bottom-5 z-[200] flex flex-col gap-2 sm:w-96 pointer-events-none"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.type] || Info;
        const tone = TONE[t.type] || TONE.info;
        return (
          <div
            key={t.id}
            role={t.type === "error" ? "alert" : "status"}
            className={`pointer-events-auto bg-surface border border-border border-l-4 ${tone.split(" ")[0]} rounded-md shadow-e2 p-3.5 flex items-start gap-3 motion-safe:animate-fade-up`}
          >
            <Icon size={18} aria-hidden="true" className={`shrink-0 mt-0.5 ${tone.split(" ")[1]}`} />
            <div className="flex-1 min-w-0">
              {t.title && <div className="font-semibold text-sm text-ink">{t.title}</div>}
              {t.message && <div className="text-sm text-ink-secondary mt-0.5">{t.message}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default ToastViewport;
