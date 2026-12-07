/** Portal sign-in (Figma "01 — Super Admin Login") and authenticator set-up. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { homeFor } from "@/auth/home";
import { BoltIcon, CheckIcon } from "@/components/icons";
import { PasswordField } from "@/ops/AdminAuthPages";
import { errorText } from "@/ops/ui";
import { portal } from "@/super/api";
import { Problem } from "@/super/ui";
import "@/super/super.css";

function Split({ children }: { children: ReactNode }) {
  return (
    <div className="admin sp-auth">
      <aside className="sp-auth-side">
        <p className="sp-brand">
          <BoltIcon /> ChargeHub
        </p>
        <p className="sp-brand-sub">Super Admin Console</p>
        <div className="sp-auth-pitch">
          <h1>Privileged access. Controlled operations.</h1>
          <p>
            Manage platform health, technical maintenance and application releases from one secure
            workspace.
          </p>
          <h2>Security controls</h2>
          <ul>
            {["Multi-factor authentication", "Role-based permissions", "Full audit trail"].map((t) => (
              <li key={t}>
                <CheckIcon /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="sp-auth-foot">Restricted environment</p>
      </aside>
      <main className="sp-auth-main">
        <div className="card sp-auth-card">{children}</div>
      </main>
    </div>
  );
}

export function SuperLoginPage() {
  const { user, login, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const otpRef = useRef<HTMLInputElement>(null);

  if (!loading && user) return <Navigate to={user.can_open_portal ? "/super" : homeFor(user)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Never remembered: a privileged session ends with the browser.
      await login(email.trim(), password, false, { otp, trustDevice: trust });
    } catch (err) {
      setError(errorText(err, "Could not sign in"));
      if (err instanceof ApiError && err.status === 428) otpRef.current?.focus();
      setBusy(false);
    }
  }

  return (
    <Split>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="center">
          <h2>Welcome back</h2>
          <p className="muted">Sign in to the ChargeHub Super Admin Console</p>
        </div>
        <label className="field">
          <span>Work email address</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <label className="field">
          <span>Authenticator code</span>
          <input
            ref={otpRef}
            inputMode="text"
            autoComplete="one-time-code"
            placeholder="Enter your 6-digit verification code"
            maxLength={20}
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
          />
          <small className="faint">
            First time here? Leave this empty. A recovery code works too.
          </small>
        </label>
        <label className="check">
          <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
          <span>Trust this device for 30 days</span>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-block" disabled={busy || !email.trim() || !password}>
          {busy ? "Signing in…" : "Secure sign in"}
        </button>
        <p className="center small">
          <Link to="/ops/forgot-password">Forgot your password?</Link>
        </p>
        <p className="center faint small sp-auth-legal">
          Lost your phone? Another administrator can reset your authenticator. All privileged
          actions are logged and may require additional approval.
        </p>
      </form>
    </Split>
  );
}

/** Shown in place of the portal until this session has passed MFA. */
export function MfaSetup() {
  const { logout, applySession } = useAuth();
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);
  // Each call makes a new secret, so it must run exactly once per visit.
  const setup = useQuery({
    queryKey: ["mfa-setup"],
    queryFn: portal.mfaSetup,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const confirm = useMutation({ mutationFn: () => portal.mfaConfirm(code.trim()) });
  const done = confirm.data;

  if (done) {
    return (
      <Split>
        <div className="stack">
          <div>
            <h2>Save your recovery codes</h2>
            <p className="muted">
              Each one signs you in once if you lose your phone. They will not be shown again.
            </p>
          </div>
          <ul className="sp-codes">
            {done.recovery_codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void navigator.clipboard?.writeText(done.recovery_codes.join("\n"))}
          >
            Copy codes
          </button>
          <label className="check">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span>I have stored these somewhere safe</span>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!saved}
            onClick={() => {
              applySession(done.session);
              void queryClient.resetQueries({ queryKey: ["portal"] });
            }}
          >
            Open the console
          </button>
        </div>
      </Split>
    );
  }

  return (
    <Split>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          confirm.mutate();
        }}
      >
        <div>
          <h2>Set up your authenticator</h2>
          <p className="muted">
            Scan this with Google Authenticator, Microsoft Authenticator or any similar app, then
            enter the code it shows.
          </p>
        </div>
        <Problem error={setup.error} />
        {setup.data && (
          <>
            <img className="sp-qr" src={setup.data.qr_data_uri} alt="Authenticator QR code" />
            <details className="small">
              <summary>Can’t scan it?</summary>
              <p>Enter this key by hand:</p>
              <code className="sp-secret">{setup.data.secret}</code>
            </details>
          </>
        )}
        <label className="field">
          <span>6-digit code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <Problem error={confirm.error} />
        <button
          className="btn btn-primary"
          disabled={confirm.isPending || code.replace(/\D/g, "").length !== 6}
        >
          {confirm.isPending ? "Checking…" : "Turn on"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={logout}>
          Sign out
        </button>
      </form>
    </Split>
  );
}
