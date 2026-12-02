import React, { Children, cloneElement, isValidElement, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const inputBase =
  "w-full min-h-11 rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-[0.9375rem] text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-ink-secondary focus:outline-none focus-visible:border-accent-600 focus-visible:ring-2 focus-visible:ring-accent-600/30 aria-[invalid=true]:border-critical aria-[invalid=true]:focus-visible:ring-critical/30 disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed";

export function Label({ children, htmlFor, required, className = "" }) {
  return (
    <label htmlFor={htmlFor} className={`block text-sm font-medium text-ink ${className}`}>
      {children}
      {required && (
        <span aria-hidden="true" className="text-critical ml-0.5">
          *
        </span>
      )}
    </label>
  );
}

const isControl = (child) => isValidElement(child) && [Input, Textarea, Select, PasswordInput].includes(child.type);

/**
 * Wraps one control with its label, hint and error and wires them together:
 * the label targets the control, and the control points at the hint/error
 * through aria-describedby and is flagged aria-invalid. Pass a function as
 * children when the control is wrapped in other elements.
 */
export function FieldGroup({ label, hint, error, children, className = "" }) {
  const uid = useId();
  const controlId = `${uid}-control`;
  const hintId = `${uid}-hint`;
  const errorId = `${uid}-error`;
  const render = typeof children === "function" ? children : null;
  const only = !render && Children.count(children) === 1 ? Children.toArray(children)[0] : null;

  // Render-prop form for a control wrapped in other markup (a password input
  // with a show button, say): children receives the props to put on the control.
  if (render) {
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
    return (
      <div className={`flex flex-col gap-1.5 ${className}`}>
        {label && <Label htmlFor={controlId}>{label}</Label>}
        {render({ id: controlId, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
        {hint && (
          <span id={hintId} className="text-xs text-ink-muted">
            {hint}
          </span>
        )}
        {error && (
          <span id={errorId} role="alert" className="text-xs text-critical">
            {error}
          </span>
        )}
      </div>
    );
  }

  if (!isControl(only)) {
    // A composite control (a set of buttons, say): label the group instead.
    return (
      <div role="group" aria-labelledby={label ? `${uid}-label` : undefined} className={`flex flex-col gap-1.5 ${className}`}>
        {label && (
          <span id={`${uid}-label`} className="block text-sm font-medium text-ink">
            {label}
          </span>
        )}
        {children}
        {hint && !error && <span className="text-xs text-ink-muted">{hint}</span>}
        {error && (
          <span role="alert" className="text-xs text-critical">
            {error}
          </span>
        )}
      </div>
    );
  }

  const describedBy = [error ? errorId : null, hint ? hintId : null, only.props["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  const control = cloneElement(only, {
    id: only.props.id || controlId,
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : only.props["aria-invalid"],
  });

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <Label htmlFor={only.props.id || controlId} required={only.props.required}>
          {label}
        </Label>
      )}
      {control}
      {hint && (
        <span id={hintId} className="text-xs text-ink-muted">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className="text-xs text-critical">
          {error}
        </span>
      )}
    </div>
  );
}

export function Input({ icon: Icon, className = "", ...props }) {
  if (Icon) {
    return (
      <div className="relative">
        <Icon size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input className={`${inputBase} pl-10 ${className}`} {...props} />
      </div>
    );
  }
  return <input className={`${inputBase} ${className}`} {...props} />;
}

/** Password field with a show/hide toggle (aria-pressed). Accepts the same props as Input. */
export function PasswordInput({ className = "", ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input type={visible ? "text" : "password"} className={`${inputBase} pr-12 ${className}`} {...props} />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle"
      >
        {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}

export function Textarea({ className = "", ...props }) {
  return <textarea className={`${inputBase} resize-y min-h-[110px] ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }) {
  return (
    <select className={`${inputBase} cursor-pointer ${className}`} {...props}>
      {children}
    </select>
  );
}

export default Input;
