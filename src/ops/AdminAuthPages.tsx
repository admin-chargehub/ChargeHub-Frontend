import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";

import { api, ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { homeFor } from "@/auth/home";
import { BoltIcon, CheckIcon, EyeIcon, EyeOffIcon } from "@/components/icons";
import { errorText } from "@/ops/ui";

/** Navy hero over a white form — the Figma "01 — Operator Login" layout. */
export function AdminAuthLayout({
  heading,
  lede,
  children,
}: {
  heading: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <div className="admin ops-auth">
      <div className="ops-auth-hero">
        <span className="ops-auth-brand">ChargeHub</span>
        <h1 className="ops-auth-title">{heading}</h1>
        <p className="ops-auth-lede">{lede}</p>
        <span className="ops-auth-mark" aria-hidden="true">
          <BoltIcon />
        </span>
      </div>
      <div className="ops-auth-body">{children}</div>
    </div>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  autoFocus,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="pw-wrap">
        <input
          type={shown ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="pw-toggle"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
        >
          {shown ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
      {hint && <span className="faint small">{hint}</span>}
    </label>
  );
}

/** Rules the server enforces, shown as the user types rather than after a 422. */
function strength(pw: string): { ok: boolean; message: string } {
  if (pw.length < 8) return { ok: false, message: "At least 8 characters" };
  if (new TextEncoder().encode(pw).length > 72) return { ok: false, message: "Too long" };
  if (/^(.)\1+$/.test(pw) || /^(password|chargehub|12345678)/i.test(pw)) {
    return { ok: false, message: "Too easy to guess" };
  }
  return { ok: true, message: "Looks good" };
}

function NewPasswordFields({
  value,
  confirm,
  onValue,
  onConfirm,
}: {
  value: string;
  confirm: string;
  onValue: (v: string) => void;
  onConfirm: (v: string) => void;
}) {
  const s = strength(value);
  return (
    <>
      <PasswordField
        label="New password"
        value={value}
        onChange={onValue}
        autoComplete="new-password"
        hint={value ? s.message : "At least 8 characters"}
      />
      <PasswordField
        label="Confirm new password"
        value={confirm}
        onChange={onConfirm}
        autoComplete="new-password"
        hint={confirm && confirm !== value ? "Doesn’t match yet" : undefined}
      />
    </>
  );
}

function canSubmitNew(value: string, confirm: string): boolean {
  return strength(value).ok && value === confirm;
}

// ---------------------------------------------------------------- login ---

export function AdminLoginPage() {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  // Asked for only once the server says this account has an authenticator.
  const [needsCode, setNeedsCode] = useState(false);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={homeFor(user)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(email.trim(), password, remember, { otp });
      // A customer who finds this page is signed in to their own app rather
      // than shown a console that would 403 on every panel.
      navigate(homeFor(u), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 428) setNeedsCode(true);
      setError(errorText(err, "Could not sign in"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminAuthLayout
      heading="Admin Access"
      lede="Manage charging stations, outlets and sessions from one place."
    >
      <form className="ops-auth-form" onSubmit={submit} noValidate>
        <div>
          <h2 className="ops-auth-h2">Welcome back</h2>
          <p className="muted small">Sign in to your admin dashboard</p>
        </div>

        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="admin@chargehub.ng"
            value={email}
            required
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

        {needsCode && (
          <label className="field">
            <span>Authenticator code</span>
            <input
              autoComplete="one-time-code"
              maxLength={20}
              value={otp}
              autoFocus
              onChange={(e) => setOtp(e.target.value)}
            />
          </label>
        )}

        <div className="row-between">
          <label className="check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>Remember me</span>
          </label>
          <Link to="/ops/forgot-password" className="small ops-auth-link">
            Forgot password?
          </Link>
        </div>
        <p className="faint small ops-auth-note">
          {remember
            ? "You’ll stay signed in on this device for 30 days."
            : "You’ll be signed out when this browser closes — best on a shared computer."}
        </p>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={busy || !email.trim() || !password}
        >
          {busy ? "Signing in…" : "Log in"}
        </button>

        <p className="center faint small">
          <span aria-hidden="true">• </span>ChargeHub Admin
          <span className="ops-auth-sep"> · </span>
          <Link to="/login" className="ops-auth-link">
            Customer sign-in
          </Link>
        </p>
      </form>
    </AdminAuthLayout>
  );
}

// -------------------------------------------------------------- forgot ---

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const send = useMutation({ mutationFn: () => api.forgotPassword(email.trim()) });

  return (
    <AdminAuthLayout
      heading="Reset password"
      lede="We’ll send a link to set a new one. It works once, for 30 minutes."
    >
      {send.isSuccess ? (
        <div className="ops-auth-form">
          <span className="receipt-tick" aria-hidden="true">
            <CheckIcon />
          </span>
          <h2 className="ops-auth-h2 center">Check your email</h2>
          <p className="muted center">{send.data.detail}</p>
          {send.data.dev_reset_url && (
            <div className="ops-devnote">
              <strong>Development build.</strong> No email provider is connected yet, so the
              link is shown here instead of being sent.{" "}
              <a href={send.data.dev_reset_url}>Open reset link</a>
            </div>
          )}
          <Link to="/ops/login" className="btn btn-ghost btn-block">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form
          className="ops-auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            send.mutate();
          }}
        >
          <label className="field">
            <span>Email address</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              required
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {send.isError && <p className="error">{errorText(send.error)}</p>}
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={send.isPending || !email.includes("@")}
          >
            {send.isPending ? "Sending…" : "Send reset link"}
          </button>
          <Link to="/ops/login" className="center small ops-auth-link">
            Back to sign in
          </Link>
        </form>
      )}
    </AdminAuthLayout>
  );
}

// --------------------------------------------------------------- reset ---

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { applySession } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");

  const reset = useMutation({
    mutationFn: () => api.resetPassword(token, pw),
    onSuccess: (res) => {
      // No session when the account has an authenticator: sign in with a code.
      if (!res.session) return navigate("/ops/login", { replace: true });
      applySession(res.session);
      navigate(homeFor(res.session.user), { replace: true });
    },
  });

  return (
    <AdminAuthLayout heading="Choose a new password" lede="It replaces your old one everywhere.">
      {!token ? (
        <div className="ops-auth-form">
          <p className="error">This link is missing its token. Ask for a new one.</p>
          <Link to="/ops/forgot-password" className="btn btn-primary btn-block">
            Request a new link
          </Link>
        </div>
      ) : (
        <form
          className="ops-auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            reset.mutate();
          }}
        >
          <NewPasswordFields value={pw} confirm={confirm} onValue={setPw} onConfirm={setConfirm} />
          {reset.isError && (
            <p className="error" role="alert">
              {errorText(reset.error)}{" "}
              <Link to="/ops/forgot-password">Request a new link</Link>
            </p>
          )}
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={reset.isPending || !canSubmitNew(pw, confirm)}
          >
            {reset.isPending ? "Saving…" : "Save password"}
          </button>
        </form>
      )}
    </AdminAuthLayout>
  );
}

// ------------------------------------------------------------- change ---

/**
 * Change password form, used by Settings and by the first-sign-in gate.
 * Every other device signed in to this account is signed out by it.
 */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const { applySession } = useAuth();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");

  const change = useMutation({
    mutationFn: () => api.changePassword(current, pw),
    onSuccess: (res) => {
      applySession(res);
      setCurrent("");
      setPw("");
      setConfirm("");
      onDone?.();
    },
  });

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        change.mutate();
      }}
    >
      <PasswordField
        label="Current password"
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
      />
      <NewPasswordFields value={pw} confirm={confirm} onValue={setPw} onConfirm={setConfirm} />
      {change.isError && (
        <p className="error" role="alert">
          {errorText(change.error)}
        </p>
      )}
      {change.isSuccess && !onDone && (
        <p className="result result-ok" role="status">
          Password changed. Other devices have been signed out.
        </p>
      )}
      <button
        type="submit"
        className="btn btn-primary"
        disabled={change.isPending || !current || !canSubmitNew(pw, confirm)}
      >
        {change.isPending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

