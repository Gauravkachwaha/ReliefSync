import React from "react";

// One accent button per screen (variant "accent"); everything else is ink on ivory.
const VARIANTS = {
  primary: "bg-ink text-canvas hover:bg-ink-secondary",
  accent: "bg-accent-600 text-white hover:bg-accent-700",
  secondary: "bg-surface border border-border-strong text-ink hover:bg-surface-subtle",
  ghost: "bg-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink",
  // Destructive actions are outlined so they never dominate the screen.
  danger: "bg-surface border border-critical/40 text-critical hover:bg-critical-bg",
  success: "bg-success-bg border border-success/30 text-success hover:bg-success/15",
};

const SIZES = {
  sm: "min-h-11 sm:min-h-9 text-sm px-3.5 gap-1.5 rounded-pill",
  md: "min-h-11 text-sm px-5 gap-2 rounded-pill",
  icon: "h-11 w-11 sm:h-10 sm:w-10 rounded-md",
};

export default function Button({
  variant = "primary",
  size = "md",
  full = false,
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        "relative inline-flex items-center justify-center font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150",
        "active:translate-y-px disabled:opacity-50 disabled:pointer-events-none",
        VARIANTS[variant],
        SIZES[size],
        full ? "w-full" : "",
        className,
      ].join(" ")}
      {...props}
    >
      {/* The label stays in the layout while loading so the button keeps its width. */}
      <span className={`inline-flex items-center justify-center gap-[inherit] ${loading ? "invisible" : ""}`}>{children}</span>
      {loading && (
        <span className="absolute inset-0 inline-flex items-center justify-center" aria-hidden="true">
          <span className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />
        </span>
      )}
    </button>
  );
}

/** Icon-only button. `label` is required: it becomes the accessible name and tooltip. */
export function IconButton({ label, variant = "ghost", className = "", children, ...props }) {
  return (
    <Button variant={variant} size="icon" aria-label={label} title={label} className={className} {...props}>
      {children}
    </Button>
  );
}
