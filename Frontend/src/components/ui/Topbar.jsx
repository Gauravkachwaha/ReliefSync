import React, { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ChevronDown, LogOut, Menu } from "lucide-react";

export function Brand({ to = "/", compact = false }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 shrink-0 rounded-md" aria-label="ReliefSync AI home">
      <span className="h-8 w-8 rounded-md bg-accent-600 flex items-center justify-center" aria-hidden="true">
        <Activity size={16} className="text-white" />
      </span>
      <span className={`font-display font-medium text-lg leading-none ${compact ? "hidden sm:inline" : ""}`}>
        ReliefSync <span className="text-accent-600">AI</span>
      </span>
    </Link>
  );
}

/**
 * Account disclosure: name and role on the button, details and "Log out" in
 * the panel. Esc and an outside click close it and focus returns to the button.
 */
export function AccountMenu({ user, roleLabel, onLogout }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const name = user?.name || user?.email || "Account";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-2 rounded-md px-2.5 text-sm hover:bg-surface-subtle"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-subtle border border-border text-xs font-semibold text-ink-secondary" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden sm:block text-left leading-tight max-w-40">
          <span className="block font-medium text-ink truncate">{name}</span>
          <span className="block text-xs text-ink-muted">{roleLabel}</span>
        </span>
        <ChevronDown size={14} aria-hidden="true" className="text-ink-muted" />
        <span className="sr-only sm:hidden">Account menu for {name}</span>
      </button>

      {open && (
        <div id={panelId} className="absolute right-0 top-full mt-2 w-64 rounded-lg border border-border bg-surface shadow-e2 p-2 z-50">
          <div className="px-3 py-2 border-b border-border mb-1">
            <div className="text-sm font-medium text-ink truncate">{name}</div>
            {user?.email && user.email !== name && <div className="text-xs text-ink-muted truncate">{user.email}</div>}
            <div className="text-xs text-ink-muted mt-0.5">{roleLabel}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-critical hover:bg-critical-bg"
          >
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

/** Solid canvas bar with a bottom hairline (no blur). `onMenuClick` shows the mobile menu button. */
export function AppTopbar({ user, onLogout, roleLabel, onMenuClick, menuOpen = false }) {
  return (
    <header className="sticky top-0 z-40 h-14 md:h-16 flex items-center justify-between gap-3 px-4 md:px-6 border-b border-border bg-canvas">
      <div className="flex items-center gap-2">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink md:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        )}
        <Brand compact />
      </div>
      <AccountMenu user={user} roleLabel={roleLabel} onLogout={onLogout} />
    </header>
  );
}

export default AppTopbar;
