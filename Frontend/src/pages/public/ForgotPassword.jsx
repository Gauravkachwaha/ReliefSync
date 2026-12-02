import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { Button, FieldGroup, InlineAlert, Input } from "../../components/ui";
import { useForgotPassword } from "../../hooks/api/useAuthApi";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const forgot = useForgotPassword();

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await forgot.mutateAsync({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err.status === 503 ? "This server cannot send email right now, so password recovery is unavailable. Please contact your administrator." : err.message);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} data-page-title className="mb-2 text-3xl">
        Reset your password
      </h1>
      <p className="mb-6 text-ink-secondary">Enter the email you log in with and we will send you a link to choose a new password.</p>

      {sent ? (
        <InlineAlert tone="success" title="Check your email">
          If that address has an account, a reset link is on its way. It works once and expires in 30 minutes. Nothing arrived? Check spam, or try again in a few minutes.
        </InlineAlert>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
          {error && <InlineAlert tone="error" title="We could not send the link">{error}</InlineAlert>}
          <FieldGroup label="Email">
            <Input icon={Mail} type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} />
          </FieldGroup>
          <Button type="submit" variant="primary" loading={forgot.isPending}>
            Send reset link
          </Button>
        </form>
      )}

      <p className="mt-5 text-sm text-ink-secondary">
        <Link to="/login" className="font-semibold text-accent-600 underline underline-offset-2">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
