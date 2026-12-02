import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button, InlineAlert, Skeleton } from "../../components/ui";
import { useVerifyEmail } from "../../hooks/api/useAuthApi";
import { useAuth } from "../../context/authState";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const [token] = useState(() => {
    const value = params.get("token") || "";
    if (value) window.history.replaceState(null, "", window.location.pathname);
    return value;
  });
  const [state, setState] = useState(token ? "working" : "missing");
  const verify = useVerifyEmail();
  const { user, updateUser } = useAuth();
  const started = useRef(false);

  // Verifies on arrival: the link itself is the user's confirmation. The ref
  // stops React StrictMode from spending the single-use token twice.
  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verify
      .mutateAsync({ token })
      .then(() => {
        setState("done");
        if (user) updateUser({ emailVerifiedAt: new Date().toISOString() });
      })
      .catch(() => setState("failed"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} data-page-title className="mb-4 text-3xl">
        Confirm your email
      </h1>
      {state === "working" && (
        <div role="status" aria-label="Confirming">
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {state === "done" && (
        <>
          <InlineAlert tone="success" title="Your email is confirmed" />
          <Link to={user ? "/" : "/login"} className="mt-5 inline-flex">
            <Button variant="primary">{user ? "Continue" : "Log in"}</Button>
          </Link>
        </>
      )}
      {state === "failed" && (
        <InlineAlert tone="error" title="This link did not work">
          It may have expired or already been used. Log in and request a new verification email.
        </InlineAlert>
      )}
      {state === "missing" && <InlineAlert tone="warning" title="This link is incomplete">Open the link from your email again.</InlineAlert>}
    </div>
  );
}
