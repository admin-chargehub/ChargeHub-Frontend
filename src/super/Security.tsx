/** Audit Logs, Integrations & APIs. */

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { AuditIcon, DownloadIcon, GridIcon, LockIcon, PlusIcon, ReportsIcon, WarnIcon } from "@/components/icons";
import { formatDateLong, formatDateTime, Sheet } from "@/ops/ui";
import { relativeTime } from "@/ops/PowerBadge";
import { portal, type AuditFilters, type Webhook } from "@/super/api";
import {
  DataTable,
  Field,
  Loaded,
  OneTimeSecret,
  Page,
  Panel,
  Pill,
  Problem,
  Search,
  Select,
  ServiceList,
  Stat,
  Stats,
  Toolbar,
  useAct,
  useCan,
  useLive,
  words,
} from "@/super/ui";

// =============================================================== audit ===

const PAGE = 50;

export function AuditPage() {
  const can = useCan();
  const [filters, setFilters] = useState<AuditFilters>({});
  const [page, setPage] = useState(0);
  const set = (patch: AuditFilters) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const query = useQuery({
    queryKey: ["portal", "audit", filters, page],
    queryFn: () => portal.audit(filters, page * PAGE, PAGE),
    placeholderData: keepPreviousData,
  });
  const download = useMutation({ mutationFn: () => portal.exportAudit(filters), onSuccess: () => void query.refetch() });

  return (
    <Page
      title="System Logs & Audit Trail"
      lede="Who did what, when and from where."
      crumb="Audit Logs"
      note="Events cannot be edited or deleted: the database refuses it. Exports are logged too. Dates are UTC."
    >
      <Loaded query={query}>
        {(d) => (
          <>
            <Stats>
              <Stat Icon={AuditIcon} label="Events" value={d.events_30d.toLocaleString()} sub="Last 30 days" />
              <Stat Icon={LockIcon} tone="warn" label="Privileged changes" value={d.privileged_30d} sub="Last 30 days" />
              <Stat Icon={WarnIcon} tone={d.failed_logins_30d ? "bad" : "ok"} label="Refused staff sign-ins" value={d.failed_logins_30d} sub="Last 30 days" />
              <Stat Icon={DownloadIcon} tone="muted" label="Exports" value={d.exports_30d} sub="Last 30 days" />
            </Stats>
            <Toolbar>
              <Search value={filters.q ?? ""} onChange={(q) => set({ q })} placeholder="Search person, action or address…" />
              <Select label="Type" value={filters.group ?? ""} onChange={(group) => set({ group })}
                options={[["sign_in", "Sign-in"], ["access", "Access changes"], ["approvals", "Approvals & settings"], ["operations", "Operations"]]} />
              <Select label="Severity" value={filters.severity ?? ""} onChange={(severity) => set({ severity })}
                options={[["critical", "Critical"], ["warning", "Warning"], ["info", "Info"]]} />
              <input type="date" className="sp-date" aria-label="From date" value={filters.since ?? ""} max={filters.until} onChange={(e) => set({ since: e.target.value })} />
              <input type="date" className="sp-date" aria-label="To date" value={filters.until ?? ""} min={filters.since} onChange={(e) => set({ until: e.target.value })} />
              {can("audit", "publish") && (
                <button type="button" className="btn btn-primary" disabled={download.isPending} onClick={() => download.mutate()}>
                  <DownloadIcon className="btn-icon" /> Export
                </button>
              )}
            </Toolbar>
            <Problem error={download.error} />
            <Panel title="Events" sub={`${d.total.toLocaleString()} matching`}>
              <DataTable label="Audit events" rows={d.items} empty="No events match these filters."
                columns={[
                  { label: "What happened", render: (e) => <>{e.summary}<span className="sp-second">{words(e.action)}</span></> },
                  { label: "Who", render: (e) => e.actor_email },
                  { label: "When", render: (e) => formatDateTime(e.at) },
                  { label: "Source IP", render: (e) => e.source_ip ?? "—" },
                  { label: "Severity", render: (e) => <Pill status={e.severity} /> },
                ]} />
              {d.total > PAGE && (
                <div className="sp-pager">
                  <button type="button" className="btn btn-outline btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
                  <span className="muted small">Page {page + 1} of {Math.ceil(d.total / PAGE)}</span>
                  <button type="button" className="btn btn-outline btn-sm" disabled={(page + 1) * PAGE >= d.total} onClick={() => setPage(page + 1)}>Older</button>
                </div>
              )}
            </Panel>
          </>
        )}
      </Loaded>
    </Page>
  );
}

// ======================================================== integrations ===

const SCOPES = [
  ["stations:read", "Hubs and free outlets"],
  ["usage:read", "Session and energy totals"],
] as const;

export function IntegrationsPage() {
  const query = useLive(["integrations"], portal.integrations);
  const can = useCan()("integrations", "edit");
  const [adding, setAdding] = useState<"key" | "hook" | null>(null);
  const [secret, setSecret] = useState<{ title: string; value: string; text: string } | null>(null);
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);
  const [hookId, setHookId] = useState("");
  const revoke = useAct(portal.revokeKey, () => setRevoking(null));

  return (
    <Page
      title="Integrations & API Management"
      lede="Outside services, partner API keys and webhooks."
      crumb="Integrations"
      note="Keys and signing secrets are shown once. Webhooks never carry customer names, emails or phone numbers."
    >
      <Loaded query={query}>
        {(d) => {
          const activeKeys = d.keys.filter((k) => !k.revoked_at);
          const hook = d.webhooks.find((h) => h.id === hookId);
          return (
            <>
              <Stats>
                <Stat Icon={LockIcon} label="Active API keys" value={activeKeys.length} sub="Read-only" />
                <Stat Icon={GridIcon} label="Webhook endpoints" value={d.webhooks.length} sub={`${d.webhooks.filter((h) => h.is_active).length} active`} />
                <Stat Icon={ReportsIcon} tone="ok" label="API requests today" value={d.requests_today.toLocaleString()} sub="All clients, since 00:00 UTC" />
                <Stat Icon={WarnIcon} tone={d.errors_today ? "bad" : "ok"} label="Failed requests" value={d.errors_today} sub="Server errors today" />
              </Stats>
              <div className="sp-split sp-split-even">
                <Panel title="Connected services"><ServiceList services={d.services} /></Panel>
                <Panel title="API credentials"
                  action={can && <button type="button" className="btn btn-outline btn-sm" onClick={() => setAdding("key")}><PlusIcon className="btn-icon" /> New key</button>}>
                  {d.keys.length ? (
                    <ul className="sp-keys">
                      {d.keys.map((k) => (
                        <li key={k.id}>
                          <span className="grow">
                            <strong>{k.name}</strong> <code>…{k.last4}</code>
                            <span className="muted small block">
                              {k.scopes.join(", ")} · {k.last_used_at ? `used ${relativeTime(k.last_used_at)}` : "never used"}
                            </span>
                          </span>
                          {k.revoked_at ? <span className="faint small">Revoked {formatDateLong(k.revoked_at)}</span>
                            : can && <button type="button" className="linkbtn text-bad" onClick={() => setRevoking(k)}>Revoke</button>}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="sp-empty">No keys yet.</p>}
                </Panel>
              </div>
              <Panel title="Webhook endpoints" sub="Deliveries over the last 30 days"
                action={can && <button type="button" className="btn btn-outline btn-sm" onClick={() => setAdding("hook")}><PlusIcon className="btn-icon" /> Add webhook</button>}>
                <DataTable label="Webhooks" rows={d.webhooks} empty="No webhooks yet." onOpen={can ? (h) => setHookId(h.id) : undefined}
                  columns={[
                    { label: "Endpoint", render: (h) => <span className="sp-break">{h.url}</span> },
                    { label: "Events", render: (h) => h.events.join(", ") },
                    { label: "Last attempt", render: (h) => (h.last_attempt_at ? relativeTime(h.last_attempt_at) : "Never") },
                    { label: "Delivered", render: (h) => (h.delivered + h.failed ? `${Math.round((100 * h.delivered) / (h.delivered + h.failed))}%` : "—") + (h.waiting ? ` (${h.waiting} waiting)` : "") },
                    { label: "Status", render: (h) => <Pill status={!h.is_active ? "paused" : h.last_error ? "degraded" : "active"} /> },
                  ]} />
              </Panel>
              {adding === "hook" && (
                <NewWebhook events={d.event_types} onClose={() => setAdding(null)}
                  onMade={(value) => setSecret({ title: "Signing secret", value, text: "Give this to the partner. They use it to check that each delivery came from ChargeHub: HMAC-SHA256 of the timestamp, a dot and the body." })} />
              )}
              {hook && <WebhookSheet hook={hook} onClose={() => setHookId("")} />}
            </>
          );
        }}
      </Loaded>
      {adding === "key" && (
        <NewKey onClose={() => setAdding(null)}
          onMade={(value) => setSecret({ title: "API key", value, text: "Send it in the X-API-Key header. Store it now: it will not be shown again." })} />
      )}
      {secret && (
        <Sheet title={secret.title} subtitle="Shown once" onClose={() => setSecret(null)}>
          <OneTimeSecret value={secret.value}>{secret.text}</OneTimeSecret>
        </Sheet>
      )}
      {revoking && (
        <Sheet title={`Revoke ${revoking.name}?`} subtitle="Anything using this key stops working immediately. It cannot be undone." onClose={() => setRevoking(null)}>
          <div className="stack">
            <Problem error={revoke.error} />
            <button type="button" className="btn btn-danger" disabled={revoke.isPending} onClick={() => revoke.mutate(revoking.id)}>Revoke key</button>
          </div>
        </Sheet>
      )}
    </Page>
  );
}

function Ticks({ options, value, onChange }: { options: readonly (readonly [string, string])[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      {options.map(([v, label]) => (
        <label key={v} className="check">
          <input type="checkbox" checked={value.includes(v)} onChange={(e) => onChange(e.target.checked ? [...value, v] : value.filter((x) => x !== v))} />
          <span>{label} <code className="faint small">{v}</code></span>
        </label>
      ))}
    </div>
  );
}

function NewKey({ onClose, onMade }: { onClose: () => void; onMade: (secret: string) => void }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["stations:read"]);
  const save = useAct(
    () => portal.addKey({ name: name.trim(), scopes: scopes as "stations:read"[] }),
    (r) => { onClose(); onMade(r.secret); },
  );
  return (
    <Sheet title="New API key" subtitle="Read-only access for a partner" onClose={onClose}>
      <div className="stack">
        <Field label="Who is it for?"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field>
        <Ticks options={SCOPES} value={scopes} onChange={setScopes} />
        <Problem error={save.error} />
        <button type="button" className="btn btn-primary" disabled={save.isPending || name.trim().length < 2 || !scopes.length} onClick={() => save.mutate(undefined)}>Create key</button>
      </div>
    </Sheet>
  );
}

function NewWebhook({ events, onClose, onMade }: { events: Record<string, string>; onClose: () => void; onMade: (secret: string) => void }) {
  const [url, setUrl] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const save = useAct(
    () => portal.addWebhook({ url: url.trim(), events: picked }),
    (r) => { onClose(); onMade(r.secret); },
  );
  return (
    <Sheet title="Add webhook" onClose={onClose}>
      <div className="stack">
        <Field label="Endpoint address" hint="https only, on the public internet"><input type="url" value={url} maxLength={500} placeholder="https://" onChange={(e) => setUrl(e.target.value)} /></Field>
        <Ticks options={Object.entries(events)} value={picked} onChange={setPicked} />
        <Problem error={save.error} />
        <button type="button" className="btn btn-primary" disabled={save.isPending || !url.trim() || !picked.length} onClick={() => save.mutate(undefined)}>Add webhook</button>
      </div>
    </Sheet>
  );
}

function WebhookSheet({ hook, onClose }: { hook: Webhook; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const test = useMutation({ mutationFn: () => portal.testWebhook(hook.id) });
  const flip = useAct(() => portal.setWebhook(hook.id, !hook.is_active));
  const remove = useAct(() => portal.removeWebhook(hook.id), onClose);
  return (
    <Sheet title="Webhook" subtitle={<span className="sp-break">{hook.url}</span>} onClose={onClose}>
      <div className="stack">
        <p>{hook.events.join(", ")}</p>
        {hook.last_error && <p className="error">Last attempt: {hook.last_error}</p>}
        {test.data && (
          <p className={test.data.ok ? "result result-ok" : "error"} role="status">
            {test.data.ok ? `Test delivered (${test.data.response_code})` : `Test failed: ${test.data.error}`}
          </p>
        )}
        <Problem error={test.error ?? flip.error ?? remove.error} />
        <div className="sp-actions">
          <button type="button" className="btn btn-primary" disabled={test.isPending} onClick={() => test.mutate()}>{test.isPending ? "Sending…" : "Send test"}</button>
          <button type="button" className="btn btn-outline" disabled={flip.isPending} onClick={() => flip.mutate(undefined)}>{hook.is_active ? "Pause" : "Resume"}</button>
          <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => (sure ? remove.mutate(undefined) : setSure(true))}>
            {sure ? "Remove, and its history" : "Remove"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
