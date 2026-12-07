/** Screen Manager, App Configuration, Releases & Versions. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { BoltIcon, CalendarIcon, EditIcon, PlusIcon, SettingsIcon, SystemIcon, TagIcon } from "@/components/icons";
import { formatDateLong, formatDateTime, Sheet } from "@/ops/ui";
import { portal, type Release, type Screen, type ScreenContent, type Setting } from "@/super/api";
import {
  DataTable,
  Field,
  Loaded,
  Page,
  Panel,
  Pill,
  Problem,
  Stat,
  Stats,
  Toolbar,
  useAct,
  useCan,
  useLive,
  usePortal,
  words,
} from "@/super/ui";

// ============================================================= screens ===

const BLANK: ScreenContent = { title: "", subtitle: "", banner: "", banner_tone: "info" };

export function ScreensPage() {
  const query = useLive(["screens"], portal.screens);
  const [key, setKey] = useState("ops.dashboard");
  return (
    <Page
      title="Screen & Interface Management"
      lede="Change headings and put a notice on any screen without a release."
      crumb="Screen Manager"
      note="Layouts are part of the app itself and change through a release. Published wording reaches open apps within a minute or two."
    >
      <Loaded query={query}>
        {(screens) => {
          const screen = screens.find((s) => s.key === key) ?? screens[0];
          return (
            <div className="sp-split sp-split-list">
              <Panel title="Screen library">
                <div className="sp-list">
                  {screens.map((s) => (
                    <button key={s.key} type="button" aria-pressed={s.key === screen.key} onClick={() => setKey(s.key)}>
                      <strong>{s.name}</strong>
                      <span className="muted small">{s.app}</span>
                      {s.draft ? <Pill status="draft" /> : s.published ? <Pill status="published" /> : null}
                    </button>
                  ))}
                </div>
              </Panel>
              {/* Remounts per screen so half-typed text never lands on another. */}
              <ScreenEditor key={screen.key} screen={screen} />
            </div>
          );
        }}
      </Loaded>
    </Page>
  );
}

function ScreenEditor({ screen }: { screen: Screen }) {
  const can = useCan();
  const edit = can("screens", "edit");
  const saved = screen.draft?.content ?? screen.published?.content ?? BLANK;
  const [draft, setDraft] = useState<ScreenContent>(saved);
  const [history, setHistory] = useState(false);
  const dirty = (Object.keys(BLANK) as (keyof ScreenContent)[]).some((k) => draft[k] !== saved[k]);
  const save = useAct(() => portal.saveDraft(screen.key, draft));
  const publish = useAct(async () => {
    if (dirty) await portal.saveDraft(screen.key, draft);
    return portal.publishScreen(screen.key);
  });
  const set = (patch: Partial<ScreenContent>) => setDraft((d) => ({ ...d, ...patch }));
  const busy = save.isPending || publish.isPending;

  return (
    <Panel title={`${screen.app}: ${screen.name}`}
      sub={screen.published ? `Live: version ${screen.published.version}, published by ${screen.published.published_by_name}` : "Live: built-in wording"}
      action={screen.draft ? <Pill status="draft" /> : undefined}>
      <div className="sp-preview" aria-label="Preview">
        {draft.banner && <p className={`content-banner content-banner-${draft.banner_tone}`}>{draft.banner}</p>}
        <strong>{draft.title || screen.default_title}</strong>
        {draft.subtitle && <span className="muted">{draft.subtitle}</span>}
        <span className="sp-preview-block" />
        <span className="sp-preview-block" />
      </div>
      <fieldset className="stack sp-plain" disabled={!edit || busy}>
        {screen.headings && (
          <div className="sp-formrow">
            <Field label="Heading" hint="Empty keeps the built-in one">
              <input value={draft.title} maxLength={60} placeholder={screen.default_title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Line under the heading">
              <input value={draft.subtitle} maxLength={160} onChange={(e) => set({ subtitle: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label="Notice" hint="Empty removes it">
          <input value={draft.banner} maxLength={240} placeholder="UI Hub closes at 4 pm today" onChange={(e) => set({ banner: e.target.value })} />
        </Field>
        <Field label="Notice style">
          <select value={draft.banner_tone} onChange={(e) => set({ banner_tone: e.target.value as ScreenContent["banner_tone"] })}>
            <option value="info">Information</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </Field>
      </fieldset>
      <Problem error={save.error ?? publish.error} />
      <div className="sp-actions">
        {can("screens", "publish") && (
          <button type="button" className="btn btn-primary" disabled={busy || (!dirty && !screen.draft)} onClick={() => publish.mutate(undefined)}>Publish</button>
        )}
        {edit && <button type="button" className="btn btn-outline" disabled={busy || !dirty} onClick={() => save.mutate(undefined)}>Save draft</button>}
        <button type="button" className="btn btn-quiet" onClick={() => setHistory(true)}>Version history</button>
      </div>
      {history && (
        <Versions screen={screen} onClose={() => setHistory(false)} onUse={edit ? (c) => { setDraft(c); setHistory(false); } : undefined} />
      )}
    </Panel>
  );
}

function Versions({ screen, onClose, onUse }: { screen: Screen; onClose: () => void; onUse?: (c: ScreenContent) => void }) {
  const query = useQuery({ queryKey: ["portal", "versions", screen.key], queryFn: () => portal.screenVersions(screen.key) });
  return (
    <Sheet title="Version history" subtitle={`${screen.app}: ${screen.name}`} onClose={onClose}>
      <Loaded query={query}>
        {(list) =>
          list.length ? (
            <div className="stack">
              {list.map((v) => (
                <div key={v.id} className="sp-version">
                  <span className="grow">
                    <strong>Version {v.version}</strong> <Pill status={v.status} />
                    <span className="muted small block">
                      {v.author_name}{v.published_at && ` · ${formatDateTime(v.published_at)}`}
                    </span>
                    <span className="small block">{[v.content.title, v.content.banner].filter(Boolean).join(" · ") || "Built-in wording"}</span>
                  </span>
                  {onUse && <button type="button" className="btn btn-outline btn-sm" onClick={() => onUse(v.content)}>Use</button>}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Nothing has been changed on this screen yet.</p>
          )
        }
      </Loaded>
    </Sheet>
  );
}

// ============================================================== config ===

const show = (s: Setting, v: boolean | number) =>
  typeof v === "boolean" ? (v ? "on" : "off") : s.unit === "%" ? `${v}%` : `${v} ${s.unit}`;

export function ConfigPage() {
  const query = useLive(["config"], portal.config);
  const { data: me } = usePortal();
  const can = useCan()("config", "edit");
  const [edits, setEdits] = useState<Record<string, boolean | number>>({});
  const [reason, setReason] = useState("");
  const submit = useAct(
    () => portal.changeConfig(edits, reason.trim()),
    () => { setEdits({}); setReason(""); },
  );
  const set = (s: Setting, v: boolean | number) =>
    setEdits((old) => {
      const next = { ...old, [s.key]: v };
      if (v === s.value) delete next[s.key];
      return next;
    });

  return (
    <Page
      title="Application Configuration & Feature Controls"
      lede="Switch features on and off and adjust the rules the apps run on."
      crumb="Configuration"
      note="Changes need a second person. The exception is turning off a feature marked “can stop at once”, so an emergency never waits."
    >
      <Loaded query={query}>
        {(settings) => {
          const flags = settings.filter((s) => s.kind === "flag");
          const rules = settings.filter((s) => s.kind === "number");
          const changed = settings.filter((s) => s.key in edits);
          const instant = changed.filter((s) => s.kill_switch && edits[s.key] === false);
          const bad = changed.some((s) => {
            const v = edits[s.key];
            return typeof v === "number" && (!Number.isInteger(v) || v < s.minimum || v > s.maximum);
          });
          const pending = settings.filter((s) => s.pending !== null).length;
          return (
            <>
              <Stats>
                <Stat Icon={BoltIcon} tone="ok" label="Features on" value={`${flags.filter((f) => f.value).length} / ${flags.length}`} sub="Live now" />
                <Stat Icon={SettingsIcon} label="Business rules" value={rules.length} sub="Applied on the next request" />
                <Stat Icon={EditIcon} tone={pending ? "warn" : "ok"} label="Pending changes" value={pending} sub={pending ? "Waiting for approval" : "None"} />
                <Stat Icon={SystemIcon} tone="muted" label="Environment" value={words(me?.environment ?? "")} sub={`Version ${me?.version ?? ""}`} />
              </Stats>
              {submit.data && (
                <p className="result result-ok" role="status">
                  {submit.data.applied.length > 0 && `Switched off: ${submit.data.applied.join(", ")}. `}
                  {submit.data.change && "Sent for approval."}
                </p>
              )}
              <div className="sp-split sp-split-even">
                <Panel title="Feature controls">
                  {flags.map((s) => (
                    <div key={s.key} className="sp-setting">
                      <span className="grow">
                        <strong>{s.label}</strong>
                        <span className="muted small block">{s.description}. {s.app}{s.kill_switch && " · can stop at once"}</span>
                        {s.pending !== null && <span className="small text-warn">Waiting for approval: {show(s, s.pending)}</span>}
                      </span>
                      <input type="checkbox" role="switch" className="sp-switch" aria-label={s.label}
                        checked={(edits[s.key] ?? s.value) as boolean}
                        disabled={!can || (s.pending !== null && !(s.kill_switch && s.value))}
                        onChange={(e) => set(s, e.target.checked)} />
                    </div>
                  ))}
                </Panel>
                <Panel title="Business rules">
                  {rules.map((s) => {
                    const v = edits[s.key] ?? s.value;
                    return (
                      <label key={s.key} className="sp-setting">
                        <span className="grow">
                          <strong>{s.label}</strong>
                          <span className="muted small block">{s.description}. {s.minimum} to {s.maximum} {s.unit}</span>
                          {s.pending !== null && <span className="small text-warn">Waiting for approval: {show(s, s.pending)}</span>}
                        </span>
                        <input type="number" className="sp-number" min={s.minimum} max={s.maximum}
                          value={Number.isNaN(v) ? "" : (v as number)} disabled={!can || s.pending !== null}
                          onChange={(e) => set(s, e.target.value === "" ? Number.NaN : Number(e.target.value))} />
                      </label>
                    );
                  })}
                  <p className="faint small">Session length is set per plan, in the admin console under Plans & pricing.</p>
                </Panel>
              </div>
              {changed.length > 0 && (
                <Panel title="Review your changes" className="sp-review">
                  <ul className="sp-diff">
                    {changed.map((s) => (
                      <li key={s.key}>
                        {s.label}: {show(s, s.value)} → {Number.isNaN(edits[s.key]) ? "?" : show(s, edits[s.key])}
                        {instant.includes(s) && <strong className="text-bad"> (stops immediately)</strong>}
                      </li>
                    ))}
                  </ul>
                  <Field label="Reason"><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></Field>
                  {bad && <p className="error">A value is outside its allowed range.</p>}
                  <Problem error={submit.error} />
                  <div className="sp-actions">
                    <button type="button" className={instant.length ? "btn btn-danger" : "btn btn-primary"}
                      disabled={bad || submit.isPending || !reason.trim()} onClick={() => submit.mutate(undefined)}>
                      {instant.length === changed.length ? "Switch off now" : "Submit for approval"}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEdits({})}>Discard</button>
                  </div>
                </Panel>
              )}
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

// ============================================================ releases ===

const COMPONENTS: [Release["component"], string][] = [
  ["platform", "Platform"],
  ["gateway_firmware", "Gateway firmware"],
  ["outlet_firmware", "Outlet firmware"],
];
const STAGES: [string, string[]][] = [
  ["Development", ["development"]],
  ["Staging", ["staging", "awaiting_approval", "approved"]],
  ["Production", ["live"]],
];

export function ReleasesPage() {
  const query = useLive(["releases"], portal.releases);
  const can = useCan()("releases", "edit");
  const [component, setComponent] = useState("platform");
  const [openId, setOpenId] = useState("");
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Release & Version Management"
      lede="What is running where, and what is waiting to go out."
      crumb="Releases"
      note="This is the release record. Deploying is still done by your engineers, who mark it here afterwards; it does not push code or firmware by itself."
    >
      <Loaded query={query}>
        {(all) => {
          const list = all.filter((r) => r.component === component);
          const first = (states: string[]) => list.find((r) => states.includes(r.status));
          const live = first(["live"]);
          const waiting = all.filter((r) => r.status === "awaiting_approval").length;
          const open = all.find((r) => r.id === openId);
          return (
            <>
              <Toolbar>
                <select className="sp-select" aria-label="Component" value={component} onChange={(e) => setComponent(e.target.value)}>
                  {COMPONENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <span className="grow" />
                {can && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><PlusIcon className="btn-icon" /> Register version</button>}
              </Toolbar>
              <Stats>
                <Stat Icon={TagIcon} tone="ok" label="Production version" value={live?.version ?? "—"} sub={live ? "Live" : "None recorded"} />
                <Stat Icon={TagIcon} label="Staging version" value={first(STAGES[1][1])?.version ?? "—"} sub={first(STAGES[1][1]) ? words(first(STAGES[1][1])!.status) : "Empty"} />
                <Stat Icon={EditIcon} tone={waiting ? "warn" : "ok"} label="Awaiting approval" value={waiting} sub="All components" />
                <Stat Icon={CalendarIcon} tone="muted" label="Last deployment" value={live?.deployed_at ? formatDateLong(live.deployed_at) : "—"} sub={live?.deployed_by_name ? `By ${live.deployed_by_name}` : "None recorded"} />
              </Stats>
              <Panel title="Release pipeline">
                <ol className="sp-pipeline">
                  {STAGES.map(([name, states]) => {
                    const r = first(states);
                    return (
                      <li key={name}>
                        <span className="muted small">{name}</span>
                        <strong>{r?.version ?? "Empty"}</strong>
                        {r && <Pill status={r.status} />}
                      </li>
                    );
                  })}
                </ol>
              </Panel>
              <Panel title="Version history">
                <DataTable label="Versions" rows={list} empty="No versions registered for this component." onOpen={(r) => setOpenId(r.id)}
                  columns={[
                    { label: "Version", render: (r) => r.version },
                    { label: "Registered by", render: (r) => r.created_by_name },
                    { label: "Approved by", render: (r) => r.approved_by_name ?? "—" },
                    { label: "Deployed", render: (r) => (r.deployed_at ? formatDateTime(r.deployed_at) : "—") },
                    { label: "Status", render: (r) => <Pill status={r.status} /> },
                  ]} />
              </Panel>
              {open && <ReleaseSheet release={open} onClose={() => setOpenId("")} />}
            </>
          );
        }}
      </Loaded>
      {adding && <NewRelease component={component as Release["component"]} onClose={() => setAdding(false)} />}
    </Page>
  );
}

function NewRelease({ component, onClose }: { component: string; onClose: () => void }) {
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [kind, setKind] = useState(component);
  const save = useAct(
    () => portal.addRelease({ component: kind as "platform", version: version.trim(), notes: notes.trim() }),
    onClose,
  );
  return (
    <Sheet title="Register a version" onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={save.isPending || !version.trim() || notes.trim().length < 3} onClick={() => save.mutate(undefined)}>Register</button>}>
      <div className="stack">
        <Field label="Component">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>{COMPONENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Version" hint="Firmware must match exactly what the device reports"><input value={version} maxLength={40} placeholder="1.2.0" onChange={(e) => setVersion(e.target.value)} /></Field>
        <Field label="Release notes"><textarea rows={5} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Problem error={save.error} />
      </div>
    </Sheet>
  );
}

function ReleaseSheet({ release: r, onClose }: { release: Release; onClose: () => void }) {
  const can = useCan();
  const [reason, setReason] = useState("");
  const act = useAct((a: Parameters<typeof portal.releaseAction>[1]) => portal.releaseAction(r.id, a, reason.trim()), () => setReason(""));
  const edit = can("releases", "edit");
  const ship = edit && can("releases", "publish");
  return (
    <Sheet title={`Version ${r.version}`} subtitle={words(r.component)} onClose={onClose}>
      <div className="stack">
        <span><Pill status={r.status} /></span>
        <p className="sp-notes">{r.notes}</p>
        {edit && r.status === "development" && <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate("to_staging")}>Move to staging</button>}
        {edit && r.status === "staging" && <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate("request_approval")}>Request production approval</button>}
        {r.status === "awaiting_approval" && <p className="muted">Waiting for a super admin under Approvals.</p>}
        {ship && r.status === "approved" && <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate("mark_deployed")}>Mark as deployed</button>}
        {ship && r.status === "live" && (
          <>
            <Field label="Why roll back?"><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></Field>
            <button type="button" className="btn btn-danger" disabled={act.isPending || !reason.trim()} onClick={() => act.mutate("roll_back")}>Record a rollback</button>
          </>
        )}
        <Problem error={act.error} />
      </div>
    </Sheet>
  );
}
