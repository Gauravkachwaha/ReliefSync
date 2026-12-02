import React, { useId } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "../../hooks/useDialog";

const SIDES = {
  left: "left-0 inset-y-0 w-[min(88vw,20rem)] motion-safe:animate-slide-in-left",
  right: "right-0 inset-y-0 w-[min(100vw,28rem)] motion-safe:animate-slide-in-right",
};

/**
 * Side drawer: the mobile navigation (left) and record details (right).
 * Same focus handling as Modal: trapped, Esc closes, focus returns to the trigger.
 */
export function Sheet({ isOpen, onClose, title, side = "right", children, hideTitle = false }) {
  const titleId = useId();
  const ref = useDialog(isOpen, onClose);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-ink/50 motion-safe:animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`absolute flex flex-col bg-surface border-border shadow-e2 focus:outline-none ${side === "left" ? "border-r" : "border-l"} ${SIDES[side]}`}
      >
        <div className="flex items-center justify-between gap-3 px-5 h-14 shrink-0 border-b border-border">
          <h2 id={titleId} className={hideTitle ? "sr-only" : "text-lg"}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="-mr-2 ml-auto inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

export default Sheet;
