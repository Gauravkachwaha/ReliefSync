import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

const TONES = {
  info: { icon: Info, box: "bg-medium-bg border-medium/30", text: "text-medium" },
  success: { icon: CheckCircle2, box: "bg-success-bg border-success/30", text: "text-success" },
  warning: { icon: AlertTriangle, box: "bg-high-bg border-high/30", text: "text-high" },
  error: { icon: XCircle, box: "bg-critical-bg border-critical/30", text: "text-critical" },
};

/** Form-level or page-level message. Errors are announced immediately. */
export function InlineAlert({ tone = "info", title, children, className = "" }) {
  const { icon: Icon, box, text } = TONES[tone] || TONES.info;

  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 rounded-md border p-3.5 ${box} ${className}`}>
      <Icon size={18} aria-hidden="true" className={`shrink-0 mt-0.5 ${text}`} />
      <div className="min-w-0 text-sm">
        {title && <div className={`font-semibold ${text}`}>{title}</div>}
        {children && <div className="text-ink-secondary">{children}</div>}
      </div>
    </div>
  );
}

export default InlineAlert;
