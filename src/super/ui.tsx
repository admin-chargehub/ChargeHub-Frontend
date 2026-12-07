/** Building blocks for the Super Admin portal's desktop-first screens. */

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useState, type ComponentType, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

import { SearchIcon } from "@/components/icons";
import { ErrorState, errorText, formatDateTime, Skeletons, StatusPill } from "@/ops/ui";
import { portal, type HourPoint, type Note, type Service, type Uptime } from "@/super/api";

// --------------------------------------------------------------- access ---

export function usePortal() {
  return useQuery({ queryKey: ["portal", "me"], queryFn: portal.me, refetchInterval: 60_000 });
}

/** `can("devices", "edit")`. Hides buttons; the server is what enforces it. */
export function useCan() {
  const { data } = usePortal();
  return (area: string, action = "view") => data?.permissions[area]?.includes(action) ?? false;
}

/** A query that reloads at the interval set in App Configuration. */
export function useLive<T>(key: unknown[], queryFn: () => Promise<T>): UseQueryResult<T> {
  const { data } = usePortal();
  return useQuery({
    queryKey: ["portal", ...key],
    queryFn,
    refetchInterval: (data?.refresh_seconds ?? 30) * 1000,
  });
}

/** Mutation that refreshes every portal query afterwards. */
export function useAct<V, R>(fn: (v: V) => Promise<R>, onDone?: (r: R) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: ["portal"] });
      onDone?.(r);
    },
  });
}

/** One value in the query string, so a search hit can open its record. */
export function useParam(name: string): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams();
  return [
    params.get(name) ?? "",
    (v) =>
      setParams(
        (old) => {
          const next = new URLSearchParams(old);
          if (v) next.set(name, v);
          else next.delete(name);
          return next;
        },
        { replace: true },
      ),
  ];
}

// --------------------------------------------------------------- layout ---

export function Page({
  title,
  lede,
  crumb,
  note,
  children,
}: {
  title: string;
  lede: string;
  crumb: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sp-page">
      <header className="sp-head">
        <h1>{title}</h1>
        <p>{lede}</p>
        <p className="sp-crumb">Super Admin / {crumb}</p>
      </header>
      {children}
      {note && <p className="sp-note">{note}</p>}
    </div>
  );
}

/** Loading and failure states in one place; `children` only runs with data. */
export function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) {
    return (
      <>
        {query.isError && (
          <p className="sp-stale" role="status">
            Could not refresh. These figures may be out of date.
          </p>
        )}
        {children(query.data)}
      </>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <Skeletons count={3} height={110} />;
}

export function Panel({
  title,
  sub,
  action,
  className = "",
  children,
}: {
  title: string;
  sub?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card sp-panel ${className}`}>
      <div className="sp-panel-head">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export type Tone = "ok" | "info" | "warn" | "bad" | "muted";

export function Stats({ children }: { children: ReactNode }) {
  return <div className="sp-stats">{children}</div>;
}

export function Stat({
  Icon,
  label,
  value,
  sub,
  tone = "info",
}: {
  Icon: ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
  sub: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="card sp-stat">
      <span className={`sp-stat-icon spill-${tone}`} aria-hidden="true">
        <Icon />
      </span>
      <span className="grow">
        <span className="sp-stat-label">{label}</span>
        <span className="sp-stat-value">{value}</span>
        <span className={`sp-stat-sub sp-text-${tone}`}>{sub}</span>
      </span>
    </div>
  );
}

// -------------------------------------------------------------- filters ---

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="card sp-toolbar">{children}</div>;
}

export function Search({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="sp-search grow">
      <SearchIcon />
      <span className="sr-only">{placeholder}</span>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export type Option = readonly [value: string, label: string];

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (v: string) => void;
}) {
  return (
    <select
      className="sp-select"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{label}: All</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="faint">{hint}</small>}
    </label>
  );
}

/** Case-insensitive match across several fields. */
export function matches(q: string, ...fields: (string | null | undefined)[]): boolean {
  const term = q.trim().toLowerCase();
  return !term || fields.some((f) => f?.toLowerCase().includes(term));
}

// ---------------------------------------------------------------- table ---

export interface Column<T> {
  label: string;
  render: (row: T) => ReactNode;
}

/**
 * A table on a wide screen; stacked label/value cards on a phone. The first
 * column names the row and is the button that opens it.
 */
export function DataTable<T extends { id: string }>({
  label,
  columns,
  rows,
  onOpen,
  openId,
  empty,
}: {
  label: string;
  columns: Column<T>[];
  rows: T[];
  onOpen?: (row: T) => void;
  openId?: string;
  empty: string;
}) {
  if (!rows.length) return <p className="sp-empty">{empty}</p>;
  const [first, ...rest] = columns;
  return (
    <div className="sp-tablewrap">
      <table className="sp-table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={`${onOpen ? "sp-row-open" : ""}${row.id === openId ? " sp-row-on" : ""}`}
              onClick={onOpen && (() => onOpen(row))}
            >
              <th scope="row">
                {onOpen ? (
                  <button
                    type="button"
                    className="sp-rowbtn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(row);
                    }}
                  >
                    {first.render(row)}
                  </button>
                ) : (
                  first.render(row)
                )}
              </th>
              {rest.map((c) => (
                <td key={c.label} data-label={c.label}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="sp-facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "Not reported"}</dd>
        </div>
      ))}
    </dl>
  );
}

// --------------------------------------------------------------- status ---

const TONES: Record<string, Tone> = {
  critical: "bad",
  high: "warn",
  medium: "info",
  low: "muted",
  warning: "warn",
  info: "muted",
  healthy: "ok",
  fault: "bad",
  offline: "bad",
  online: "ok",
  maintenance: "warn",
  operational: "ok",
  degraded: "warn",
  down: "bad",
  simulated: "warn",
  not_connected: "muted",
  open: "bad",
  acknowledged: "warn",
  investigating: "info",
  monitoring: "info",
  resolved: "ok",
  assigned: "info",
  scheduled: "info",
  in_progress: "warn",
  awaiting_parts: "warn",
  completed: "ok",
  active: "ok",
  invited: "warn",
  suspended: "bad",
  live: "ok",
  approved: "info",
  awaiting_approval: "warn",
  staging: "info",
  rolled_back: "bad",
  published: "ok",
  draft: "warn",
  pending: "warn",
  rejected: "bad",
  succeeded: "ok",
  failed: "bad",
  queued: "info",
  sent: "info",
  paused: "muted",
};

export function Pill({ status }: { status: string }) {
  return <StatusPill status={status} tone={TONES[status.toLowerCase()] ?? "muted"} />;
}

export function words(v: string): string {
  const s = v.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function ServiceList({ services }: { services: Service[] }) {
  return (
    <ul className="sp-services">
      {services.map((s) => (
        <li key={s.name}>
          <strong>{s.name}</strong>
          <span className="muted">{s.detail}</span>
          <Pill status={s.state} />
        </li>
      ))}
    </ul>
  );
}

export function uptimeText(u: Uptime): { value: string; sub: string } {
  if (u.percent === null) return { value: "—", sub: "Needs an hour of data" };
  const days = Math.max(1, Math.round((Date.now() - new Date(u.since!).getTime()) / 86_400_000));
  return { value: `${u.percent}%`, sub: days === 1 ? "Last 24 hours" : `Last ${days} days` };
}

// ---------------------------------------------------------------- chart ---

const hour = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Hourly bars, one series. An hour with no samples is a dashed stub. */
export function HourBars({
  label,
  points,
  value,
  format,
  ceiling,
  limit,
}: {
  label: string;
  points: HourPoint[];
  value: (p: HourPoint) => number | null;
  format: (n: number) => string;
  /** Fixed top of the scale, for percentages. */
  ceiling?: number;
  /** Bars above this are drawn in the warning colour. */
  limit?: number;
}) {
  const [on, setOn] = useState<number | null>(null);
  const values = points.map((p) => (p.cpu_pct === null ? null : value(p)));
  const peak = Math.max(0, ...values.map((v) => v ?? 0));
  const top = ceiling ?? Math.max(1, peak);
  const peakAt = values.indexOf(peak);
  const shown = on ?? (peak > 0 ? peakAt : null);
  const every = Math.ceil(points.length / 6);

  return (
    <figure className="sp-bars" aria-label={label}>
      <p className="sp-bars-read" aria-hidden="true">
        {shown === null ? (
          "Nothing recorded yet"
        ) : (
          <>
            {on === null && "Peak "}
            <strong>{values[shown] === null ? "No data" : format(values[shown]!)}</strong> at{" "}
            {hour(points[shown].at)}
          </>
        )}
      </p>
      <div className="sp-bars-plot" onPointerLeave={() => setOn(null)}>
        {values.map((v, i) => (
          <div
            key={points[i].at}
            className={on === i ? "sp-bars-col sp-bars-on" : "sp-bars-col"}
            onPointerEnter={() => setOn(i)}
          >
            <span
              className={`sp-bar${v === null ? " sp-bar-none" : ""}${limit && v && v > limit ? " sp-bar-over" : ""}`}
              style={{ height: v === null ? undefined : `${Math.max((v / top) * 100, 1.5)}%` }}
            />
            <span className="sr-only">
              {hour(points[i].at)}: {v === null ? "no data" : format(v)}
            </span>
          </div>
        ))}
      </div>
      <div className="sp-bars-axis" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.at}>{i % every === 0 ? hour(p.at) : ""}</span>
        ))}
      </div>
    </figure>
  );
}

// ------------------------------------------------------------- messages ---

export function Problem({ error }: { error: unknown }) {
  return error ? (
    <p className="error" role="alert">
      {errorText(error)}
    </p>
  ) : null;
}

export function Timeline({ notes }: { notes: Note[] }) {
  return (
    <ol className="sp-timeline">
      {notes.map((n) => (
        <li key={n.id}>
          <span>{n.body}</span>
          <small className="faint">
            {n.actor_name} · {formatDateTime(n.at)}
          </small>
        </li>
      ))}
    </ol>
  );
}

/** A value shown once: temporary password, API key, signing secret. */
export function OneTimeSecret({ value, children }: { value: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <code className="sp-secret">{value}</code>
      <p className="small">{children}</p>
      <button
        type="button"
        className="btn btn-outline"
        onClick={() => void navigator.clipboard?.writeText(value).then(() => setCopied(true))}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
