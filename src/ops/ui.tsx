/**
 * Building blocks shared by every admin console screen.
 *
 * Kept deliberately small: a page header, a bottom sheet, a stat card, a
 * status pill and the loading / empty / error states. Anything a single
 * screen needs stays in that screen.
 */

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { api, type WhoAmIOut } from "@/api/client";
import { BackIcon, CloseIcon, WarnIcon } from "@/components/icons";
import { useScreenContent } from "@/components/ScreenContent";

// ------------------------------------------------------------- context ---

/**
 * What this staff member may do. Fetched once and cached for the session:
 * permissions do not change mid-visit, and every screen asks.
 */
export function useWhoami() {
  return useQuery({
    queryKey: ["ops", "whoami"],
    queryFn: api.opsWhoami,
    staleTime: 5 * 60_000,
  });
}

export type Permissions = WhoAmIOut;

// ---------------------------------------------------------------- page ---

export function OpsPage({
  title,
  subtitle,
  action,
  back,
  narrow,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** Route for the back arrow, for screens below a tab. */
  back?: string;
  /** Single-task screens (a form, one session) keep a readable column on a
   *  laptop instead of stretching across the whole content area. */
  narrow?: boolean;
  children: ReactNode;
}) {
  const content = useScreenContent();
  const line = content?.subtitle || subtitle;
  return (
    <div className={narrow ? "ops-page ops-narrow" : "ops-page"}>
      <header className="ops-head">
        {back && (
          <Link to={back} className="iconbtn ops-back" aria-label="Back">
            <BackIcon />
          </Link>
        )}
        <span className="grow">
          <h1>{content?.title || title}</h1>
          {line && <p className="muted">{line}</p>}
        </span>
        {action && <span className="ops-head-action">{action}</span>}
      </header>
      {children}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ops-section">
      <div className="ops-section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// --------------------------------------------------------------- cards ---

export function StatCard({
  label,
  value,
  sub,
  tone,
  to,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** Colour of the sub line: ok (green, the design's default), warn, bad, muted. */
  tone?: "ok" | "warn" | "bad" | "muted";
  to?: string;
}) {
  const body = (
    <>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className={`stat-sub stat-sub-${tone ?? "ok"}`}>{sub}</span>}
    </>
  );
  return to ? (
    <Link to={to} className="card stat card-link">
      {body}
    </Link>
  ) : (
    <div className="card stat">{body}</div>
  );
}

const PILL_TONES: Record<string, string> = {
  online: "ok",
  available: "ok",
  active: "ok",
  completed: "muted",
  paid: "ok",
  posted: "ok",
  settled: "ok",
  in_use: "info",
  "in use": "info",
  reserved: "warn",
  running: "info",
  pending: "warn",
  approved: "info",
  maintenance: "warn",
  cash: "warn",
  offline: "muted",
  closed: "muted",
  fault: "bad",
  faulty: "bad",
  rejected: "bad",
  blocked: "bad",
  inactive: "muted",
};

/** The design's rounded status chip. Tone follows the word unless given. */
export function StatusPill({ status, tone }: { status: string; tone?: string }) {
  const key = status.toLowerCase();
  const t = tone ?? PILL_TONES[key] ?? "muted";
  return <span className={`spill spill-${t}`}>{status.replace(/_/g, " ")}</span>;
}

export function Meter({ value, total, label }: { value: number; total: number; label?: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <span className="meter" role="meter" aria-valuenow={value} aria-valuemin={0}
      aria-valuemax={total} aria-label={label ?? "Availability"}>
      <span className="meter-fill" style={{ width: `${pct}%` }} />
    </span>
  );
}

// -------------------------------------------------------------- states ---

export function Skeletons({ count = 3, height = 72 }: { count?: number; height?: number }) {
  return (
    <div className="ops-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="card ops-state" role="alert">
      <WarnIcon className="ops-state-icon ops-state-bad" />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="card ops-state">
      <p className="ops-state-title">{title}</p>
      {children && <p className="muted small">{children}</p>}
      {action}
    </div>
  );
}

// --------------------------------------------------------------- sheet ---

/**
 * Bottom sheet on a phone, centred dialog on a wide screen.
 *
 * A native <dialog>: focus trapping, Esc-to-close and an inert page behind
 * it come free, and all three are easy to get wrong by hand.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet ops-sheet"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
    >
      <div className="sheet-grip" aria-hidden="true" />
      <div className="row-between ops-sheet-head">
        <span>
          <h2 className="sheet-title">{title}</h2>
          {subtitle && <p className="sheet-sub muted">{subtitle}</p>}
        </span>
        <button type="button" className="iconbtn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>
      <div className="ops-sheet-body">{children}</div>
      {footer && <div className="ops-sheet-foot">{footer}</div>}
    </dialog>
  );
}

// -------------------------------------------------------------- inputs ---

/** "1,500" / "₦1,500.50" → kobo. NaN when it is not a sum of money. */
export function parseNairaToKobo(input: string): number {
  const clean = input.replace(/[₦,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return Number.NaN;
  return Math.round(Number(clean) * 100);
}

export function MoneyInput({
  value,
  onChange,
  id,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  autoFocus?: boolean;
}) {
  return (
    <span className="money-input">
      <span aria-hidden="true">₦</span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        autoFocus={autoFocus}
        placeholder="0"
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}

export function errorText(err: unknown, fallback = "Something went wrong"): string {
  return err instanceof Error ? err.message : fallback;
}

/** Compact naira for tight stat cards: ₦45.6k, ₦1.2m. */
export function formatNairaCompact(kobo: number): string {
  const naira = kobo / 100;
  const abs = Math.abs(naira);
  const sign = naira < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}₦${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (abs >= 10_000) return `${sign}₦${(abs / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${sign}₦${Math.round(abs).toLocaleString("en-NG")}`;
}

/** Percentage change, or null when there is nothing to compare against. */
export function percentChange(now: number, before: number): number | null {
  if (before === 0) return null;
  return ((now - before) / before) * 100;
}

export function formatChange(pct: number | null, suffix: string): { text: string; tone: "ok" | "bad" | "muted" } {
  if (pct === null) return { text: `No data ${suffix.replace(/^vs /, "for ")}`, tone: "muted" };
  const rounded = Math.round(pct * 10) / 10;
  if (rounded === 0) return { text: `No change ${suffix}`, tone: "muted" };
  return {
    text: `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}% ${suffix}`,
    tone: rounded > 0 ? "ok" : "bad",
  };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function formatDateLong(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}
