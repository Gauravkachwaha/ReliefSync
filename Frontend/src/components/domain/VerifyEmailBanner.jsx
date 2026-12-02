import React, { useState } from "react";
import { MailWarning, X } from "lucide-react";
import { Button } from "../ui";
import { useAuth } from "../../context/authState";
import { useToast } from "../../context/toastState";
import { useSendVerification } from "../../hooks/api/useAuthApi";

const DISMISS_KEY = "reliefsync:verify-banner-dismissed";

/** Asks signed-in users to confirm their email. Never blocks anything; dismissible for the session. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const send = useSendVerification();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === "1");
  const [sent, setSent] = useState(false);

  // Only when the API says so: accounts without the field are never nagged.
  if (!user || user.emailVerifiedAt !== null || dismissed) return null;

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  const handleSend = async () => {
    try {
      const res = await send.mutateAsync();
      if (res.data?.alreadyVerified) setDismissed(true);
      else {
        setSent(true);
        toast.success("Verification email sent", "Open the link in it to confirm your address.");
      }
    } catch (err) {
      toast.error("We could not send the email", err.status === 503 ? "Email is not set up on this server." : err.message);
    }
  };

  return (
    <div role="region" aria-label="Email verification" className="mb-6 flex flex-col gap-3 rounded-lg border border-high/30 bg-high-bg p-3.5 sm:flex-row sm:items-center">
      <MailWarning size={18} aria-hidden="true" className="shrink-0 text-high" />
      <p className="flex-1 text-sm text-ink">
        {sent ? "Check your inbox for the verification link." : "Please confirm your email address. It lets you recover your account if you forget your password."}
      </p>
      <div className="flex items-center gap-2">
        {!sent && (
          <Button variant="secondary" size="sm" loading={send.isPending} onClick={handleSend}>
            Send verification email
          </Button>
        )}
        <button type="button" onClick={dismiss} aria-label="Dismiss email verification reminder" className="inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle sm:h-9 sm:w-9">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default VerifyEmailBanner;
