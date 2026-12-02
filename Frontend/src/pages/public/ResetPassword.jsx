import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, FieldGroup, InlineAlert, PasswordInput } from "../../components/ui";
import { useResetPassword } from "../../hooks/api/useAuthApi";
import { useToast } from "../../context/toastState";

export default function ResetPassword() {
  const [params] = useSearchParams();
  // Read once, then take the secret out of the address bar and history so it
  // cannot leak through screenshots, history sync or a Referer header.
  const [token] = useState(() => {
    const value = params.get("token") || "";
    if (value) window.history.replaceState(null, "", window.location.pathname);
    return value;
  });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const reset = useResetPassword();
  const toast = useToast();
  const navigate = useNavigate();

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setFieldError("");
    if (password.length < 8) return setFieldError("Use at least 8 characters.");
    if (password !== confirm) return setFieldError("The two passwords do not match.");

    try {
      await reset.mutateAsync({ token, password });
      toast.success("Password updated", "Log in with your new password. You were signed out everywhere.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.status === 400 ? "This link is invalid, already used or has expired." : err.message);
    }
  };

  if (!token) {
    return (
      <div className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
        <h1 tabIndex={-1} data-page-title className="mb-4 text-3xl">
          Choose a new password
        </h1>
        <InlineAlert tone="warning" title="This link is incomplete">
          Open the link from your email again, or <Link to="/forgot-password" className="font-semibold underline">request a new one</Link>.
        </InlineAlert>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} data-page-title className="mb-2 text-3xl">
        Choose a new password
      </h1>
      <p className="mb-6 text-ink-secondary">You will be signed out of every device once it is changed.</p>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
        {error && (
          <InlineAlert tone="error" title="Could not change the password">
            {error} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
          </InlineAlert>
        )}
        <FieldGroup label="New password" hint="At least 8 characters." error={fieldError}>
          <PasswordInput required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </FieldGroup>
        <FieldGroup label="Confirm new password">
          <PasswordInput required autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </FieldGroup>
        <Button type="submit" variant="primary" loading={reset.isPending}>
          Change password
        </Button>
      </form>
    </div>
  );
}
