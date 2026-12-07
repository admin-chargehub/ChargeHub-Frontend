/** Network & Hubs, Devices, Maintenance, Incidents. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import {
  BoltIcon,
  CalendarIcon,
  CheckIcon,
  PlusIcon,
  SettingsIcon,
  StationsIcon,
  UserIcon,
  WarnIcon,
} from "@/components/icons";
import { relativeTime } from "@/ops/PowerBadge";
import { formatDateLong, Sheet } from "@/ops/ui";
import { portal, type Hub } from "@/super/api";
import {
  DataTable,
  Facts,
  Field,
  Loaded,
  matches,
  Page,
  Panel,
  Pill,
  Problem,
  Search,
  Select,
  Stat,
  Stats,
  Timeline,
  Toolbar,
  useAct,
  useCan,
  useLive,
  useParam,
  words,
  type Option,
} from "@/super/ui";

const options = (...values: string[]): Option[] => values.map((v) => [v, words(v)]);
const PRIORITIES = options("critical", "high", "medium", "low");
type Priority = "critical" | "high" | "medium" | "low";

function usePeople() {
  return useQuery({ queryKey: ["portal", "people"], queryFn: portal.people }).data ?? [];
}

function PersonSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const people = usePeople();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Nobody yet</option>
      {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
    </select>
  );
}

function PrioritySelect({ value, onChange }: { value: string; onChange: (v: Priority) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Priority)}>
      {PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

// ================================================================ hubs ===

export function HubsPage() {
  const query = useLive(["hubs"], portal.hubs);
  const can = useCan();
  const [q, setQ] = useParam("q");
  const [region, setRegion] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<Hub | "new" | null>(null);
  const editable = can("network", "edit") || can("network", "publish");

  return (
    <Page
      title="Network & Hub Management"
      lede="Every charging hub, where it is and whether it is reporting."
      crumb="Network & Hubs"
      note="Hub changes are recorded in the audit trail. A new hub stays closed to customers until it is opened."
    >
      <Loaded query={query}>
        {(hubs) => {
          const count = (s: string) => hubs.filter((h) => h.status === s).length;
          const rows = hubs.filter(
            (h) => matches(q, h.name, h.slug, h.address) && (!region || h.region === region) && (!status || h.status === status),
          );
          const regions = [...new Set(hubs.flatMap((h) => (h.region ? [h.region] : [])))].sort();
          return (
            <>
              <Stats>
                <Stat Icon={StationsIcon} label="Total hubs" value={hubs.length}
                  sub={`${hubs.reduce((n, h) => n + h.outlets_total, 0)} outlets`} />
                <Stat Icon={CheckIcon} tone="ok" label="Online" value={count("online")} sub="Reporting normally" />
                <Stat Icon={SettingsIcon} tone={count("maintenance") ? "warn" : "muted"} label="Under maintenance" value={count("maintenance")} sub={count("maintenance") ? "Work in progress" : "None"} />
                <Stat Icon={WarnIcon} tone={count("offline") ? "bad" : "ok"} label="Offline" value={count("offline")}
                  sub={count("offline") ? "Not reporting" : "None"} />
              </Stats>
              <Toolbar>
                <Search value={q} onChange={setQ} placeholder="Search hub, ID or location…" />
                <Select label="Region" value={region} onChange={setRegion} options={regions.map((r) => [r, r] as const)} />
                <Select label="Status" value={status} onChange={setStatus} options={options("online", "maintenance", "offline", "closed")} />
                {can("network", "edit") && (
                  <button type="button" className="btn btn-primary" onClick={() => setOpen("new")}>
                    <PlusIcon className="btn-icon" /> Add hub
                  </button>
                )}
              </Toolbar>
              <Panel title="Charging hubs">
                <DataTable label="Charging hubs" rows={rows} empty="No hubs match these filters." onOpen={editable ? setOpen : undefined}
                  columns={[
                    { label: "Hub", render: (h) => <>{h.name}<span className="sp-second">{h.slug}</span></> },
                    { label: "Location", render: (h) => <>{h.address ?? "—"}{h.region && <span className="sp-second">{h.region}</span>}</> },
                    { label: "Available", render: (h) => `${h.outlets_available} of ${h.outlets_total}` },
                    { label: "Last report", render: (h) => (h.last_seen_at ? relativeTime(h.last_seen_at) : "Never") },
                    { label: "Open work", render: (h) => h.open_work_orders || "—" },
                    { label: "Status", render: (h) => <Pill status={h.status} /> },
                  ]} />
              </Panel>
            </>
          );
        }}
      </Loaded>
      {open && <HubSheet hub={open === "new" ? null : open} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function HubSheet({ hub, onClose }: { hub: Hub | null; onClose: () => void }) {
  const can = useCan();
  const [name, setName] = useState(hub?.name ?? "");
  const [address, setAddress] = useState(hub?.address ?? "");
  const [region, setRegion] = useState(hub?.region ?? "");
  const [outlets, setOutlets] = useState("8");
  const [reason, setReason] = useState("");
  const fields = { name: name.trim(), address: address.trim() || null, region: region.trim() || null };
  const save = useAct(
    () => (hub ? portal.updateHub(hub.id, fields) : portal.addHub({ ...fields, outlets: Number(outlets) })),
    onClose,
  );
  const flip = useAct(() => portal.setHubActive(hub!.id, !hub!.is_active, reason.trim()), onClose);
  const n = Number(outlets);
  const valid = name.trim().length > 1 && (hub || (Number.isInteger(n) && n >= 1 && n <= 50));
  return (
    <Sheet title={hub ? hub.name : "Add a hub"} subtitle={hub ? `Hub ID ${hub.slug}` : "It starts closed to customers."} onClose={onClose}>
      <div className="stack">
        {can("network", "edit") && (
          <>
            <Field label="Name"><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Address"><input value={address} maxLength={255} onChange={(e) => setAddress(e.target.value)} /></Field>
            <Field label="Region"><input value={region} maxLength={60} onChange={(e) => setRegion(e.target.value)} /></Field>
            {!hub && (
              <Field label="Outlets" hint="1 to 50, the most one gateway can address">
                <input type="number" min={1} max={50} value={outlets} onChange={(e) => setOutlets(e.target.value)} />
              </Field>
            )}
            <button type="button" className="btn btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate(undefined)}>
              {hub ? "Save changes" : "Add hub"}
            </button>
          </>
        )}
        {hub && can("network", "publish") && (
          <div className="stack ops-danger-zone">
            {hub.is_active && (
              <Field label="Why is it closing?" hint="Running sessions finish; no new bookings are taken.">
                <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
            <button type="button" className={hub.is_active ? "btn btn-danger" : "btn btn-secondary"}
              disabled={flip.isPending || (hub.is_active && !reason.trim())} onClick={() => flip.mutate(undefined)}>
              {hub.is_active ? "Close to customers" : "Open to customers"}
            </button>
          </div>
        )}
        <Problem error={save.error ?? flip.error} />
      </div>
    </Sheet>
  );
}

// ============================================================= devices ===

export function DevicesPage() {
  const query = useLive(["devices"], portal.devices);
  const can = useCan();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [health, setHealth] = useState("");
  const [openId, setOpenId] = useParam("id");
  const run = useAct(portal.diagnostics);

  return (
    <Page
      title="Device Management & Diagnostics"
      lede="Hub gateways and outlet modules: firmware, signal and health."
      crumb="Devices"
      note="Devices register themselves with their first message. Run diagnostics asks every reachable outlet module to self-test."
    >
      <Loaded query={query}>
        {(devices) => {
          const count = (h: string) => devices.filter((d) => d.health === h).length;
          const rows = devices.filter(
            (d) => matches(q, d.code, d.station_name, d.outlet_label) && (!kind || d.kind === kind) && (!health || d.health === health),
          );
          const pct = devices.length ? Math.round((100 * count("healthy")) / devices.length) : 0;
          return (
            <>
              <Stats>
                <Stat Icon={BoltIcon} label="Registered devices" value={devices.length}
                  sub={`Across ${new Set(devices.map((d) => d.station_name)).size} hubs`} />
                <Stat Icon={CheckIcon} tone="ok" label="Healthy" value={count("healthy")} sub={`${pct}% of devices`} />
                <Stat Icon={WarnIcon} tone={count("offline") ? "bad" : "ok"} label="Offline" value={count("offline")} sub="No recent heartbeat" />
                <Stat Icon={WarnIcon} tone={count("fault") ? "bad" : count("warning") ? "warn" : "ok"} label="Faults"
                  value={count("fault")} sub={`${count("warning")} more with warnings`} />
              </Stats>
              <Toolbar>
                <Search value={q} onChange={setQ} placeholder="Search device ID, hub or outlet…" />
                <Select label="Type" value={kind} onChange={setKind} options={[["gateway", "Gateways"], ["outlet", "Outlet modules"]]} />
                <Select label="Health" value={health} onChange={setHealth} options={options("healthy", "warning", "fault", "offline")} />
                {can("devices", "edit") && (
                  <button type="button" className="btn btn-primary" disabled={run.isPending || !devices.length} onClick={() => run.mutate(undefined)}>
                    Run diagnostics
                  </button>
                )}
              </Toolbar>
              {run.data && (
                <p className="result result-ok" role="status">
                  Self-test requested on {run.data.queued} outlets{run.data.skipped ? `, ${run.data.skipped} skipped (offline or already testing)` : ""}.
                </p>
              )}
              <Problem error={run.error} />
              <div className={openId ? "sp-split" : ""}>
                <Panel title="Device inventory">
                  <DataTable label="Devices" rows={rows} openId={openId} onOpen={(d) => setOpenId(d.id)}
                    empty={devices.length ? "No devices match these filters." : "No device has reported yet."}
                    columns={[
                      { label: "Device ID", render: (d) => d.code },
                      { label: "Hub / outlet", render: (d) => `${d.station_name} / ${d.outlet_label ?? "Gateway"}` },
                      { label: "Firmware", render: (d) => d.firmware_version ?? "—" },
                      { label: "Last heartbeat", render: (d) => (d.last_heartbeat_at ? relativeTime(d.last_heartbeat_at) : "Never") },
                      { label: "Health", render: (d) => <Pill status={d.health} /> },
                    ]} />
                </Panel>
                {openId && <DevicePanel key={openId} id={openId} onClose={() => setOpenId("")} />}
              </div>
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

function DevicePanel({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useLive(["device", id], () => portal.device(id));
  const can = useCan();
  const [raw, setRaw] = useState(false);
  const test = useAct(() => portal.selfTest(id));
  return (
    <Panel title="Device diagnostics" className="sp-detail"
      action={<button type="button" className="linkbtn" onClick={onClose}>Close</button>}>
      <Loaded query={query}>
        {(d) => (
          <>
            <p className="sp-detail-title">{d.code}</p>
            <Pill status={d.health} />
            {d.reasons.length > 0 && <ul className="sp-diff">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            <Facts
              items={
                d.kind === "gateway"
                  ? [
                      ["Firmware", d.firmware_version],
                      ["Uplink", d.uplink && d.uplink.toUpperCase()],
                      ["Network signal", d.rssi_dbm !== null ? `${d.rssi_dbm} dBm` : null],
                      ["Last heartbeat", d.last_heartbeat_at ? relativeTime(d.last_heartbeat_at) : "Never"],
                      ["Telemetry queue", d.buffered_events !== null ? `${d.buffered_events} pending` : null],
                      ["Running for", d.uptime_s !== null ? `${Math.floor(d.uptime_s / 3600)} hours` : null],
                    ]
                  : [
                      ["State", d.state && words(d.state)],
                      ["Temperature", d.temperature_c !== null ? `${d.temperature_c} °C` : null],
                      ["Last heartbeat", d.last_heartbeat_at ? relativeTime(d.last_heartbeat_at) : "Never"],
                    ]
              }
            />
            {d.commands.map((c) => (
              <p key={c.id} className="small sp-command">
                <Pill status={c.status} /> {words(c.type)}, {relativeTime(c.created_at)}
                {c.detail && <span className="muted block">{c.detail}</span>}
              </p>
            ))}
            <Problem error={test.error} />
            <div className="sp-actions">
              {d.kind === "outlet" && can("devices", "edit") && (
                <button type="button" className="btn btn-primary" disabled={test.isPending || d.health === "offline"} onClick={() => test.mutate(undefined)}>
                  Run self-test
                </button>
              )}
              <button type="button" className="btn btn-outline" aria-expanded={raw} onClick={() => setRaw((v) => !v)}>
                {raw ? "Hide" : "View"} raw telemetry
              </button>
            </div>
            {raw && <pre className="sp-raw" tabIndex={0}>{d.last_payload ? JSON.stringify(d.last_payload, null, 2) : "No message yet"}</pre>}
          </>
        )}
      </Loaded>
    </Panel>
  );
}

// ========================================================= maintenance ===

const WORK = ["open", "assigned", "scheduled", "in_progress", "awaiting_parts", "completed", "cancelled"] as const;

export function MaintenancePage() {
  const query = useLive(["work-orders"], portal.workOrders);
  const can = useCan();
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useParam("id");
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Maintenance & Service Management"
      lede="Faults, scheduled servicing and who is on them."
      crumb="Maintenance"
      note="Taking an outlet out of service in the admin console raises a work order here. Completing the order does not switch the outlet back on."
    >
      <Loaded query={query}>
        {(w) => {
          const rows = w.items.filter(
            (o) => matches(q, o.title, o.station_name, `WO-${o.number}`) && (!priority || o.priority === priority) && (!status || o.status === status),
          );
          return (
            <>
              <Stats>
                <Stat Icon={SettingsIcon} label="Open work orders" value={w.open} sub={`${w.unassigned} awaiting assignment`} />
                <Stat Icon={WarnIcon} tone={w.critical ? "bad" : "ok"} label="Critical" value={w.critical} sub={w.critical ? "Needs someone now" : "None"} />
                <Stat Icon={CalendarIcon} tone={w.due_this_week ? "warn" : "muted"} label="Due in 7 days" value={w.due_this_week} sub="Includes overdue" />
                <Stat Icon={CheckIcon} tone="ok" label="Completed this month" value={w.completed_this_month}
                  sub={w.on_target_pct === null ? "No due dates to measure" : `${w.on_target_pct}% on time`} />
              </Stats>
              <Toolbar>
                <Search value={q} onChange={setQ} placeholder="Search work order, issue or hub…" />
                <Select label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} />
                <Select label="Status" value={status} onChange={setStatus} options={options(...WORK)} />
                {can("maintenance", "edit") && (
                  <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                    <PlusIcon className="btn-icon" /> Create work order
                  </button>
                )}
              </Toolbar>
              <Panel title="Work orders" sub={`Showing ${rows.length} of ${w.items.length}, by priority and due date`}>
                <DataTable label="Work orders" rows={rows} empty={w.items.length ? "No work orders match." : "No work orders yet."}
                  onOpen={(o) => setOpenId(o.id)}
                  columns={[
                    { label: "Work order", render: (o) => <>{o.title}<span className="sp-second">WO-{o.number}</span></> },
                    { label: "Hub", render: (o) => o.station_name + (o.outlet_label ? ` / ${o.outlet_label}` : "") },
                    { label: "Priority", render: (o) => <Pill status={o.priority} /> },
                    { label: "Assigned to", render: (o) => o.assignee?.full_name ?? "Nobody yet" },
                    { label: "Due", render: (o) => (o.due_at ? formatDateLong(o.due_at) : "—") },
                    { label: "Status", render: (o) => <Pill status={o.status} /> },
                  ]} />
              </Panel>
            </>
          );
        }}
      </Loaded>
      {adding && <NewWorkOrder onClose={() => setAdding(false)} />}
      {openId && <WorkOrderSheet id={openId} onClose={() => setOpenId("")} />}
    </Page>
  );
}

function HubSelect({ value, onChange, none }: { value: string; onChange: (v: string) => void; none: string }) {
  const hubs = useQuery({ queryKey: ["portal", "hubs"], queryFn: portal.hubs });
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {hubs.data?.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
    </select>
  );
}

/** End of the chosen local day: "due Friday" is met by finishing on Friday. */
const dueIso = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);

function NewWorkOrder({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [station, setStation] = useState("");
  const [outlet, setOutlet] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState("");
  const outlets = useQuery({ queryKey: ["portal", "outlets", station], queryFn: () => portal.hubOutlets(station), enabled: !!station });
  const save = useAct(
    () =>
      portal.addWorkOrder({
        title: title.trim(),
        description: description.trim() || null,
        station_id: station,
        outlet_id: outlet || null,
        priority,
        assignee_id: assignee || null,
        due_at: dueIso(due),
      }),
    onClose,
  );
  return (
    <Sheet title="Create work order" onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={save.isPending || title.trim().length < 3 || !station} onClick={() => save.mutate(undefined)}>Create</button>}>
      <div className="stack">
        <Field label="What needs doing?"><input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Details (optional)"><textarea rows={3} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Hub"><HubSelect value={station} none="Choose a hub" onChange={(v) => { setStation(v); setOutlet(""); }} /></Field>
        {station && (
          <Field label="Outlet">
            <select value={outlet} onChange={(e) => setOutlet(e.target.value)}>
              <option value="">Whole hub</option>
              {outlets.data?.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Priority"><PrioritySelect value={priority} onChange={setPriority} /></Field>
        <Field label="Assign to"><PersonSelect value={assignee} onChange={setAssignee} /></Field>
        <Field label="Due date (optional)"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Problem error={save.error} />
      </div>
    </Sheet>
  );
}

function NoteForm({ busy, onSend }: { busy: boolean; onSend: (note: string, clear: () => void) => void }) {
  const [note, setNote] = useState("");
  return (
    <form className="sp-noteform" onSubmit={(e) => { e.preventDefault(); if (note.trim()) onSend(note.trim(), () => setNote("")); }}>
      <input aria-label="Add a note" placeholder="Add a note" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
      <button className="btn btn-outline" disabled={busy || !note.trim()}>Add</button>
    </form>
  );
}

function WorkOrderSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useLive(["work-order", id], () => portal.workOrder(id));
  const can = useCan()("maintenance", "edit");
  const act = useAct((b: Parameters<typeof portal.updateWorkOrder>[1]) => portal.updateWorkOrder(id, b));
  return (
    <Sheet title={query.data ? `WO-${query.data.number}` : "Work order"} subtitle={query.data?.title} onClose={onClose}>
      <Loaded query={query}>
        {(o) => (
          <div className="stack">
            {o.description && <p>{o.description}</p>}
            <Facts items={[
              ["Hub", o.station_name + (o.outlet_label ? ` / ${o.outlet_label}` : "")],
              ["Raised by", o.created_by_name],
              ["Due", o.due_at ? formatDateLong(o.due_at) : "No date"],
              ...(can ? [] : ([["Status", words(o.status)], ["Assigned to", o.assignee?.full_name ?? "Nobody yet"]] as [string, string][])),
            ]} />
            {can && (
              <div className="sp-formrow">
                <Field label="Status">
                  <select value={o.status} disabled={act.isPending} onChange={(e) => act.mutate({ status: e.target.value as (typeof WORK)[number] })}>
                    {WORK.map((s) => <option key={s} value={s}>{words(s)}</option>)}
                  </select>
                </Field>
                <Field label="Priority"><PrioritySelect value={o.priority} onChange={(priority) => act.mutate({ priority })} /></Field>
                <Field label="Assigned to"><PersonSelect value={o.assignee?.id ?? ""} onChange={(v) => act.mutate({ assignee_id: v || null })} /></Field>
                <Field label="Change due date">
                  <input type="date" onChange={(e) => e.target.value && act.mutate({ due_at: dueIso(e.target.value) })} />
                </Field>
              </div>
            )}
            <Problem error={act.error} />
            {can && <NoteForm busy={act.isPending} onSend={(note, clear) => act.mutate({ note }, { onSuccess: clear })} />}
            <Timeline notes={o.notes} />
          </div>
        )}
      </Loaded>
    </Sheet>
  );
}

// =========================================================== incidents ===

export function IncidentsPage() {
  const query = useLive(["incidents"], portal.incidents);
  const can = useCan();
  const [q, setQ] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useParam("id");
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Alerts & Incident Management"
      lede="What is broken, how bad it is and who has it."
      crumb="Incidents"
      note="A hub that stops reporting opens an incident by itself, and closes it when it is back."
    >
      <Loaded query={query}>
        {(d) => {
          const rows = d.items.filter(
            (i) => matches(q, i.title, i.service, i.station_name, `INC-${i.number}`) && (!severity || i.severity === severity) && (!status || i.status === status),
          );
          const avg = d.average_minutes_to_resolve;
          return (
            <>
              <Stats>
                <Stat Icon={WarnIcon} tone={d.critical ? "bad" : "ok"} label="Critical" value={d.critical} sub={d.critical ? "Immediate action" : "None open"} />
                <Stat Icon={WarnIcon} tone={d.high ? "warn" : "ok"} label="High priority" value={d.high} sub="Open now" />
                <Stat Icon={UserIcon} label="Acknowledged" value={d.acknowledged} sub="Someone is on it" />
                <Stat Icon={CheckIcon} tone="ok" label="Resolved, last 24 h" value={d.resolved_today}
                  sub={avg === null ? "None" : `Average ${avg < 90 ? `${avg} min` : `${Math.round(avg / 60)} hours`}`} />
              </Stats>
              <Toolbar>
                <Search value={q} onChange={setQ} placeholder="Search incident, service or hub…" />
                <Select label="Severity" value={severity} onChange={setSeverity} options={PRIORITIES} />
                <Select label="Status" value={status} onChange={setStatus} options={options("open", "acknowledged", "investigating", "monitoring", "resolved")} />
                {can("incidents", "edit") && (
                  <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                    <PlusIcon className="btn-icon" /> Create incident
                  </button>
                )}
              </Toolbar>
              <div className={openId ? "sp-split" : ""}>
                <Panel title="Incidents">
                  <DataTable label="Incidents" rows={rows} openId={openId} onOpen={(i) => setOpenId(i.id)}
                    empty={d.items.length ? "No incidents match." : "No incidents recorded."}
                    columns={[
                      { label: "Incident", render: (i) => <>{i.title}<span className="sp-second">INC-{i.number}</span></> },
                      { label: "Service", render: (i) => i.service },
                      { label: "Severity", render: (i) => <Pill status={i.severity} /> },
                      { label: "Detected", render: (i) => relativeTime(i.detected_at) },
                      { label: "Status", render: (i) => <Pill status={i.status} /> },
                    ]} />
                </Panel>
                {openId && <IncidentPanel key={openId} id={openId} onClose={() => setOpenId("")} />}
              </div>
            </>
          );
        }}
      </Loaded>
      {adding && <NewIncident onClose={() => setAdding(false)} />}
    </Page>
  );
}

const NEXT: Record<string, ["acknowledged" | "investigating" | "monitoring", string]> = {
  open: ["acknowledged", "Acknowledge"],
  acknowledged: ["investigating", "Open investigation"],
  investigating: ["monitoring", "Fix applied, watch it"],
};

function IncidentPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useLive(["incident", id], () => portal.incident(id));
  const can = useCan()("incidents", "edit");
  const act = useAct((b: Parameters<typeof portal.updateIncident>[1]) => portal.updateIncident(id, b));
  return (
    <Panel title="Incident detail" className="sp-detail" action={<button type="button" className="linkbtn" onClick={onClose}>Close</button>}>
      <Loaded query={query}>
        {(i) => {
          const next = NEXT[i.status];
          const live = can && i.status !== "resolved";
          return (
            <>
              <p className="sp-detail-title">INC-{i.number} · {i.title}</p>
              <span className="sp-actions"><Pill status={i.severity} /><Pill status={i.status} /></span>
              <Facts items={[
                ["Affected service", i.service],
                ["Hub", i.station_name ?? "Not hub-specific"],
                ["First detected", relativeTime(i.detected_at)],
                ["Raised by", i.created_by_name],
                ["Customer impact", i.impact ?? "Not described"],
                ["Assigned to", i.assignee?.full_name ?? "Nobody yet"],
              ]} />
              {live && (
                <Field label="Assign to"><PersonSelect value={i.assignee?.id ?? ""} onChange={(v) => act.mutate({ assignee_id: v || null })} /></Field>
              )}
              <Problem error={act.error} />
              {live && (
                <div className="sp-actions">
                  {next && <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate({ status: next[0] })}>{next[1]}</button>}
                  {i.source === "manual" && (
                    <button type="button" className="btn btn-outline" disabled={act.isPending} onClick={() => act.mutate({ status: "resolved" })}>Resolve</button>
                  )}
                </div>
              )}
              {can && <NoteForm busy={act.isPending} onSend={(note, clear) => act.mutate({ note }, { onSuccess: clear })} />}
              <Timeline notes={i.notes} />
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}

function NewIncident({ onClose }: { onClose: () => void }) {
  const can = useCan();
  const [title, setTitle] = useState("");
  const [service, setService] = useState("");
  const [severity, setSeverity] = useState<Priority>("high");
  const [impact, setImpact] = useState("");
  const [station, setStation] = useState("");
  const [assignee, setAssignee] = useState("");
  const save = useAct(
    () =>
      portal.addIncident({
        title: title.trim(), service: service.trim(), severity, impact: impact.trim() || null,
        station_id: station || null, assignee_id: assignee || null,
      }),
    onClose,
  );
  return (
    <Sheet title="Create incident" onClose={onClose}
      footer={<button type="button" className="btn btn-primary btn-block" disabled={save.isPending || title.trim().length < 3 || service.trim().length < 2} onClick={() => save.mutate(undefined)}>Create</button>}>
      <div className="stack">
        <Field label="What is happening?"><input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Affected service">
          <input value={service} maxLength={60} list="sp-services" onChange={(e) => setService(e.target.value)} />
        </Field>
        <datalist id="sp-services">
          {["API", "Bookings", "Payments", "Hub telemetry", "Outlets", "Sign-in"].map((s) => <option key={s} value={s} />)}
        </datalist>
        <Field label="Severity"><PrioritySelect value={severity} onChange={setSeverity} /></Field>
        <Field label="Customer impact (optional)"><input value={impact} maxLength={300} onChange={(e) => setImpact(e.target.value)} /></Field>
        {can("network") && <Field label="Hub (optional)"><HubSelect value={station} none="Not hub-specific" onChange={setStation} /></Field>}
        <Field label="Assign to"><PersonSelect value={assignee} onChange={setAssignee} /></Field>
        <Problem error={save.error} />
      </div>
    </Sheet>
  );
}
