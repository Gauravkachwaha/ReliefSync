import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

async function writeToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Older browsers and non-secure contexts.
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  if (!ok) throw new Error("Copy is not available");
}

/** A read-only monospace value with a copy button. Shows "Copied" for 1.5 seconds. */
export function CopyField({ label, value, className = "" }) {
  const [state, setState] = useState("idle");
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await writeToClipboard(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1500);
  };

  return (
    <div className={className}>
      {label && <div className="eyebrow mb-1.5">{label}</div>}
      <div className="flex items-stretch gap-2">
        <code className="flex-1 min-w-0 flex items-center rounded-md border border-border bg-surface-subtle px-3 py-2 font-mono text-sm text-ink break-all select-all">
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label={label ? `Copy ${label}` : "Copy"}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-subtle"
        >
          {state === "copied" ? <Check size={16} aria-hidden="true" className="text-success" /> : <Copy size={16} aria-hidden="true" />}
          <span className="hidden sm:inline">{state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}</span>
        </button>
      </div>
      <span className="sr-only" role="status">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Copy failed" : ""}
      </span>
    </div>
  );
}

export default CopyField;
