import React from "react";
import { Inbox, AlertTriangle, RefreshCw } from "lucide-react";
import Button from "./Button";

/** Say what is empty and what happens next. Pass `action` for "Clear filters" and the like. */
export function EmptyState({ icon: Icon = Inbox, title, message, action, className = "" }) {
  return (
    <div className={`border border-dashed border-border-strong rounded-lg text-center py-12 px-6 ${className}`}>
      <Icon className="mx-auto mb-3 text-ink-muted" size={32} aria-hidden="true" />
      <h3 className="text-ink font-semibold text-base mb-1">{title}</h3>
      {message && <p className="text-ink-secondary text-sm max-w-sm mx-auto">{message}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** A human message, a Retry wired to refetch, and the request id for support. */
export function ErrorState({ title = "Something went wrong", message, onRetry, requestId, className = "" }) {
  return (
    <div role="alert" className={`border border-critical/30 bg-critical-bg rounded-lg text-center py-10 px-6 ${className}`}>
      <AlertTriangle className="mx-auto mb-3 text-critical" size={30} aria-hidden="true" />
      <h3 className="text-ink font-semibold text-base mb-1">{title}</h3>
      {message && <p className="text-ink-secondary text-sm max-w-sm mx-auto">{message}</p>}
      {onRetry && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </Button>
        </div>
      )}
      {requestId && <p className="mt-3 text-xs text-ink-muted font-mono">Request ID: {requestId}</p>}
    </div>
  );
}

export default EmptyState;
