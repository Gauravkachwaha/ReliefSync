import React, { useId } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "../../hooks/useDialog";

/**
 * Centred dialog on tablet and desktop, bottom sheet below 640px.
 * Focus is trapped, Esc closes, and focus returns to the trigger.
 */
export function Modal({ isOpen, onClose, title, children, maxWidth = "sm:max-w-lg" }) {
  const titleId = useId();
  const ref = useDialog(isOpen, onClose);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/50 motion-safe:animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-t-lg sm:rounded-lg border border-border bg-surface p-5 sm:p-6 shadow-e2 sm:m-6 focus:outline-none motion-safe:animate-sheet-up sm:motion-safe:animate-fade-up`}
      >
        <div className="flex items-start justify-between gap-4 mb-4 pb-3 border-b border-border">
          <h2 id={titleId} className="text-xl">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="-mr-2 -mt-1 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export default Modal;
