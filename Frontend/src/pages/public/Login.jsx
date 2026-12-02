import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { FieldGroup, Input, PasswordInput, Button, InlineAlert } from "../../components/ui";
import { useAuth } from "../../context/authState";
import { ROLE_HOME } from "../../context/roles";

// Demo logins exist only for local development against the seeded demo data.
// The flag is resolved at build time, so production builds drop the
// credentials from the bundle entirely. Super admin credentials are never
// listed here.
const SHOW_DEMO_LOGINS = import.meta.env.VITE_SHOW_DEMO_LOGINS === "true";

const DEMOS = SHOW_DEMO_LOGINS
  ? [
      { label: "Demo NGO admin", email: "ngo@reliefsync.local", password: "ngo12345" },
      { label: "Demo volunteer", email: "volunteer@reliefsync.local", password: "volunteer12345" },
    ]
  : [];

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await login(email.trim(), password);
      navigate(ROLE_HOME[user.role] || "/");
    } catch (err) {
      setError(err.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : err.message || "We could not sign you in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md flex-1 px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} data-page-title className="text-3xl mb-2">
        Log in
      </h1>
      <p className="text-ink-secondary mb-6">For NGO teams, volunteers and platform coordinators.</p>

      <form onSubmit={handleLogin} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
        {error && <InlineAlert tone="error" title="Could not log in">{error}</InlineAlert>}

        {DEMOS.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {DEMOS.map((demo) => (
              <Button
                key={demo.label}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEmail(demo.email);
                  setPassword(demo.password);
                }}
              >
                {demo.label}
              </Button>
            ))}
          </div>
        )}

        <FieldGroup label="Email">
          <Input icon={Mail} type="email" required autoComplete="username" placeholder="name@organisation.org" value={email} onChange={(event) => setEmail(event.target.value)} />
        </FieldGroup>
        <FieldGroup label="Password">
          <PasswordInput required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </FieldGroup>
        <Link to="/forgot-password" className="-mt-1 self-start text-sm font-medium text-accent-600 underline underline-offset-2">
          Forgot your password?
        </Link>
        <Button type="submit" variant="primary" full loading={busy}>
          Log in
        </Button>
      </form>

      <p className="mt-5 text-sm text-ink-secondary">
        Relief organisation?{" "}
        <Link to="/register-ngo" className="font-semibold text-accent-600 underline underline-offset-2">
          Register your NGO
        </Link>
      </p>
    </div>
  );
}
