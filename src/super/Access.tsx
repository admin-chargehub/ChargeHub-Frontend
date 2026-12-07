/** Team & Roles, Permissions, Approvals. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { CheckIcon, LockIcon, PlusIcon, SettingsIcon, UserIcon, UsersIcon } from "@/components/icons";
import { roleLabel } from "@/auth/home";
import { relativeTime } from "@/ops/PowerBadge";
import { formatDateTime, Sheet } from "@/ops/ui";
import { portal, type Change, type Role, type Staff } from "@/super/api";
import {
  DataTable,
  Field,
  Loaded,
  matches,
  OneTimeSecret,
  Page,
  Panel,
  Pill,
  Problem,
  Search,
  Select,
  Stat,
  Stats,
  Toolbar,
  useAct,
  useCan,
  useLive,
  useParam,
  usePortal,
  words,
} from "@/super/ui";

// ================================================================ team ===

const staffStatus = (s: Staff) =>
  !s.is_active ? "suspended" : s.must_change_password && !s.last_login_at ? "invited" : "active";

const staffRole = (s: Staff) =>
  s.role === "technician"
    ? (s.access_role?.name ?? "No access yet")
    : roleLabel(s.role) + (s.access_role ? ` + ${s.access_role.name}` : "");

type Secret = { name: string; email: string; password: string; waiting: boolean };

export function TeamPage() {
  const query = useLive(["team"], portal.team);
  const can = useCan();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useParam("id");
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [notice, setNotice] = useState("");

  return (
    <Page
      title="Team & Role Management"
      lede="Who can sign in to ChargeHub’s staff tools, and what they can reach."
      crumb="Team & Roles"
      note="Access changes take effect immediately. Anything that grants or restores super admin access needs a second super admin."
    >
      <Loaded query={query}>
        {(team) => {
          const open = team.find((s) => s.id === openId);
          const rows = team.filter(
            (s) =>
              matches(q, s.full_name, s.email, s.team) &&
              (!role || staffRole(s) === role) &&
              (!status || staffStatus(s) === status),
          );
          const count = (f: (s: Staff) => boolean) => team.filter(f).length;
          const noMfa = count((s) => s.role === "super_admin" && s.is_active && !s.mfa_enabled);
          return (
            <>
              <Stats>
                <Stat Icon={UsersIcon} label="Team members" value={team.length}
                  sub={`${count((s) => s.is_active)} active`} />
                <Stat Icon={LockIcon} tone={noMfa ? "warn" : "ok"} label="Super Admins"
                  value={count((s) => s.role === "super_admin")}
                  sub={noMfa ? `${noMfa} without an authenticator` : "All use an authenticator"} />
                <Stat Icon={SettingsIcon} label="Technical team" value={count((s) => s.role === "technician")}
                  sub="Portal access by role" />
                <Stat Icon={UserIcon} tone={count((s) => staffStatus(s) === "invited") ? "warn" : "muted"} label="Pending invites"
                  value={count((s) => staffStatus(s) === "invited")} sub="Never signed in" />
              </Stats>
              <Toolbar>
                <Search value={q} onChange={setQ} placeholder="Search name, email or team…" />
                <Select label="Role" value={role} onChange={setRole}
                  options={[...new Set(team.map(staffRole))].sort().map((r) => [r, r] as const)} />
                <Select label="Status" value={status} onChange={setStatus}
                  options={[["active", "Active"], ["invited", "Invited"], ["suspended", "Suspended"]]} />
                {can("team", "edit") && (
                  <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                    <PlusIcon className="btn-icon" /> Invite member
                  </button>
                )}
              </Toolbar>
              {notice && <p className="result result-ok" role="status">{notice}</p>}
              <Panel title="Team members">
                <DataTable label="Team members" rows={rows} empty="Nobody matches these filters."
                  onOpen={can("team", "edit") ? (s) => setOpenId(s.id) : undefined}
                  columns={[
                    { label: "Team member", render: (s) => <>{s.full_name}<span className="sp-second">{s.email}</span></> },
                    { label: "Role", render: staffRole },
                    { label: "Team", render: (s) => s.team ?? "—" },
                    { label: "Status", render: (s) => <Pill status={staffStatus(s)} /> },
                    { label: "Authenticator", render: (s) => (s.mfa_enabled ? "On" : "Not set up") },
                    { label: "Last active", render: (s) => (s.last_login_at ? relativeTime(s.last_login_at) : "Never") },
                  ]} />
              </Panel>
              {(adding || (open && can("team", "edit"))) && (
                <StaffSheet
                  key={open?.id ?? "new"}
                  staff={adding ? null : open!}
                  onClose={() => {
                    setAdding(false);
                    setOpenId("");
                  }}
                  onSecret={setSecret}
                  onWaiting={() => setNotice("Sent for approval. Another super admin has to agree before it applies.")}
                />
              )}
            </>
          );
        }}
      </Loaded>
      {secret && (
        <Sheet title="Temporary password" subtitle={`For ${secret.name}`} onClose={() => setSecret(null)}>
          <OneTimeSecret value={secret.password}>
            Give this to {secret.name} in person or by phone. They sign in with{" "}
            <strong>{secret.email}</strong> and choose their own password. It will not be shown again.
            {secret.waiting && " Super admin access starts once another super admin approves it."}
          </OneTimeSecret>
        </Sheet>
      )}
    </Page>
  );
}

type AccountRole = "technician" | "operator" | "admin" | "super_admin";

const ACCOUNT_ROLES: [AccountRole, string, string][] = [
  ["technician", "Technical team", "This portal only, limited by an access role."],
  ["operator", "Operator", "Admin console: counter, sessions, outlet faults."],
  ["admin", "Admin", "Admin console: hubs, reports, wallet."],
  ["super_admin", "Super admin", "Everything. Needs a second super admin to approve."],
];

function StaffSheet({
  staff,
  onClose,
  onSecret,
  onWaiting,
}: {
  staff: Staff | null;
  onClose: () => void;
  onSecret: (s: Secret) => void;
  onWaiting: () => void;
}) {
  const { data: me } = usePortal();
  const perms = useQuery({ queryKey: ["portal", "permissions"], queryFn: portal.permissions });
  const can = useCan();
  const hubs = useQuery({ queryKey: ["portal", "hubs"], queryFn: portal.hubs, enabled: can("network") });
  const [name, setName] = useState(staff?.full_name ?? "");
  const [email, setEmail] = useState("");
  const [team, setTeam] = useState(staff?.team ?? "");
  const [role, setRole] = useState<AccountRole>((staff?.role as AccountRole) ?? "technician");
  const [access, setAccess] = useState(staff?.access_role?.id ?? "");
  const [stations, setStations] = useState<string[]>(staff?.stations.map((s) => s.id) ?? []);
  const self = staff?.id === me?.user_id;
  const isSuper = staff?.role === "super_admin";
  const scoped = role === "operator" || role === "admin";

  const finish = (waiting: boolean) => {
    if (waiting) onWaiting();
    onClose();
  };
  const save = useAct(async () => {
    const accessChanged =
      role !== staff?.role ||
      access !== (staff?.access_role?.id ?? "") ||
      [...stations].sort().join() !== (staff?.stations.map((s) => s.id) ?? []).sort().join();
    const reach = { role, access_role_id: access || null, station_ids: scoped ? stations : [] };
    if (staff) {
      const res = await portal.updateStaff(staff.id, {
        full_name: name.trim(),
        team: team.trim() || null,
        ...(accessChanged && !self ? reach : {}),
      });
      finish(res.approval_needed ?? false);
    } else {
      const res = await portal.addStaff({
        email: email.trim(),
        full_name: name.trim(),
        team: team.trim() || null,
        ...reach,
      });
      onSecret({
        name: res.staff.full_name,
        email: res.staff.email,
        password: res.temporary_password,
        waiting: res.approval_needed ?? false,
      });
      onClose();
    }
  });
  const toggle = useAct(
    () => portal.updateStaff(staff!.id, { is_active: !staff!.is_active }),
    (r) => finish(r.approval_needed ?? false),
  );
  const resetPw = useAct(
    () => portal.resetPassword(staff!.id),
    (r) => {
      onSecret({ name: staff!.full_name, email: staff!.email, password: r.temporary_password, waiting: false });
      onClose();
    },
  );
  const resetMfa = useAct(
    () => portal.resetMfa(staff!.id),
    (r) => finish(r.approval_needed ?? false),
  );
  const valid =
    name.trim() && (staff || /.+@.+\..+/.test(email)) && (role !== "technician" || access || self);

  return (
    <Sheet
      title={staff ? staff.full_name : "Invite a team member"}
      subtitle={staff ? staff.email : "They get a one-time password to sign in with."}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!valid || save.isPending}
          onClick={() => save.mutate(undefined)}>
          {save.isPending ? "Saving…" : staff ? "Save changes" : "Create account"}
        </button>
      }
    >
      <div className="stack">
        <Field label="Full name">
          <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
        {!staff && (
          <Field label="Work email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        )}
        <Field label="Team (optional)">
          <input value={team} maxLength={60} placeholder="Platform, Field service…" onChange={(e) => setTeam(e.target.value)} />
        </Field>
        {self ? (
          <p className="faint small">You cannot change your own access.</p>
        ) : (
          <>
            <Field label="Account type" hint={ACCOUNT_ROLES.find(([r]) => r === role)?.[2]}>
              <select value={role} onChange={(e) => setRole(e.target.value as AccountRole)}>
                {ACCOUNT_ROLES.filter(([r]) => me?.is_super_admin || r === "technician" || r === "operator").map(
                  ([value, label]) => <option key={value} value={value}>{label}</option>,
                )}
              </select>
            </Field>
            {role !== "super_admin" && (
              <Field label={role === "technician" ? "Access role" : "Portal access (optional)"}>
                <select value={access} onChange={(e) => setAccess(e.target.value)}>
                  <option value="">{role === "technician" ? "Choose a role" : "No portal access"}</option>
                  {perms.data?.roles.filter((r) => r.id).map((r) => (
                    <option key={r.slug} value={r.id!}>{r.name}</option>
                  ))}
                </select>
              </Field>
            )}
            {scoped && hubs.data && (
              <fieldset className="ops-fieldset">
                <legend>Admin console hubs</legend>
                <p className="faint small">None ticked means every hub, including new ones.</p>
                <div className="checklist">
                  {hubs.data.map((h) => (
                    <label key={h.id} className="check">
                      <input type="checkbox" checked={stations.includes(h.id)}
                        onChange={(e) => setStations((ids) => (e.target.checked ? [...ids, h.id] : ids.filter((i) => i !== h.id)))} />
                      <span>{h.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </>
        )}
        <Problem error={save.error ?? toggle.error ?? resetPw.error ?? resetMfa.error} />
        {staff && !self && (
          <div className="sp-actions ops-danger-zone">
            {!isSuper && (
              <button type="button" className="btn btn-outline" disabled={resetPw.isPending} onClick={() => resetPw.mutate(undefined)}>
                Reset password
              </button>
            )}
            {staff.mfa_enabled && (
              <button type="button" className="btn btn-outline" disabled={resetMfa.isPending} onClick={() => resetMfa.mutate(undefined)}>
                Reset authenticator
              </button>
            )}
            <button type="button" className={staff.is_active ? "btn btn-danger" : "btn btn-secondary"}
              disabled={toggle.isPending} onClick={() => toggle.mutate(undefined)}>
              {staff.is_active ? "Suspend" : "Reactivate"}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ========================================================= permissions ===

const ACTIONS = ["view", "edit", "approve", "publish"];
type Grants = Record<string, string[]>;

/** Anything beyond view needs view; dropping view drops the rest. */
function toggled(grants: Grants, area: string, action: string): Grants {
  const now = grants[area] ?? [];
  const next = now.includes(action)
    ? action === "view" ? [] : now.filter((a) => a !== action)
    : [...new Set(["view", ...now, action])];
  return { ...grants, [area]: next };
}

export function PermissionsPage() {
  const query = useLive(["permissions"], portal.permissions);
  const can = useCan();
  const [slug, setSlug] = useState("super-admin");
  const [draft, setDraft] = useState<Grants | null>(null);
  const [fresh, setFresh] = useState<{ name: string; description: string } | null>(null);
  const [sent, setSent] = useState(false);

  const pick = (s: string) => {
    setSlug(s);
    setDraft(null);
    setFresh(null);
    setSent(false);
  };
  const save = useAct(
    () =>
      fresh
        ? portal.createRole({ ...fresh, permissions: draft ?? {} })
        : portal.updateRole(slug, { permissions: draft! }),
    () => {
      pick(slug);
      setSent(true);
    },
  );

  return (
    <Page
      title="Permissions & Access Control"
      lede="What each role may see and do in this portal. The server checks every request."
      crumb="Permissions"
      note="Permission changes need approval from a second super admin. Approving is reserved for super admins and cannot be given to a role."
    >
      <Loaded query={query}>
        {({ areas, roles }) => {
          const role = roles.find((r) => r.slug === slug) ?? roles[0];
          const grants = fresh ? (draft ?? {}) : (draft ?? role.permissions);
          const editable = can("permissions", "edit") && (fresh !== null || (role.id !== null && !role.change_pending));
          return (
            <div className="sp-split sp-split-list">
              <Panel title="Roles">
                <div className="sp-list">
                  {roles.map((r: Role) => (
                    <button key={r.slug} type="button" aria-pressed={!fresh && r.slug === role.slug} onClick={() => pick(r.slug)}>
                      <strong>{r.name}</strong>
                      <span className="muted small">{r.description || "Custom role"} · {r.members} {r.members === 1 ? "person" : "people"}</span>
                      {r.change_pending && <Pill status="pending" />}
                    </button>
                  ))}
                  {can("permissions", "edit") && (
                    <button type="button" className="sp-list-add" aria-pressed={fresh !== null}
                      onClick={() => { setFresh({ name: "", description: "" }); setDraft({}); setSent(false); }}>
                      <PlusIcon className="btn-icon" /> Create custom role
                    </button>
                  )}
                </div>
              </Panel>
              <Panel title={fresh ? "New role" : role.name}
                sub={fresh ? undefined : role.id === null ? "Holds everything and cannot be edited." : role.change_pending ? "A change to this role is waiting for approval." : undefined}>
                {sent && <p className="result result-ok" role="status">Sent for approval.</p>}
                {fresh && (
                  <div className="sp-formrow">
                    <Field label="Role name">
                      <input value={fresh.name} maxLength={60} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
                    </Field>
                    <Field label="Description">
                      <input value={fresh.description} maxLength={160} onChange={(e) => setFresh({ ...fresh, description: e.target.value })} />
                    </Field>
                  </div>
                )}
                <div className="sp-scroll">
                  <table className="sp-matrix">
                    <thead>
                      <tr>
                        <th scope="col">Area</th>
                        {ACTIONS.map((a) => <th key={a} scope="col">{a}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {areas.map((area) => (
                        <tr key={area.key}>
                          <th scope="row">{area.label}</th>
                          {ACTIONS.map((a) => (
                            <td key={a}>
                              {area.actions.includes(a) ? (
                                <input type="checkbox" aria-label={`${area.label}: ${a}`}
                                  checked={grants[area.key]?.includes(a) ?? false}
                                  disabled={!editable || a === "approve"}
                                  onChange={() => setDraft(toggled(grants, area.key, a))} />
                              ) : (
                                <span className="faint" aria-label="Not applicable">–</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Problem error={save.error} />
                {draft && (
                  <div className="sp-actions">
                    <button type="button" className="btn btn-primary" disabled={save.isPending || (fresh !== null && !fresh.name.trim())}
                      onClick={() => save.mutate(undefined)}>
                      Submit for approval
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => pick(slug)}>Discard</button>
                  </div>
                )}
              </Panel>
            </div>
          );
        }}
      </Loaded>
    </Page>
  );
}

// =========================================================== approvals ===

export function ApprovalsPage() {
  const [decided, setDecided] = useState(false);
  const query = useLive(["changes", decided], () => portal.changes(decided));
  return (
    <Page
      title="Approvals"
      lede="Privileged changes waiting for a second person. Approving one applies it immediately."
      crumb="Approvals"
      note="Nobody can approve their own request."
    >
      <div className="segmented sp-seg">
        {[["Waiting", false], ["Decided", true]].map(([label, v]) => (
          <button key={String(v)} type="button" aria-pressed={decided === v}
            className={decided === v ? "segment segment-on" : "segment"} onClick={() => setDecided(v as boolean)}>
            {label}
          </button>
        ))}
      </div>
      <Loaded query={query}>
        {(list) =>
          list.length ? (
            <div className="stack">{list.map((c) => <ChangeCard key={c.id} change={c} />)}</div>
          ) : (
            <p className="card sp-empty">{decided ? "Nothing decided yet." : "Nothing is waiting."}</p>
          )
        }
      </Loaded>
    </Page>
  );
}

function ChangeCard({ change: c }: { change: Change }) {
  const [note, setNote] = useState("");
  const act = useAct((action: "approve" | "reject" | "cancel") => portal.decide(c.id, action, note.trim()));
  return (
    <Panel title={c.title} sub={`${c.requested_by_name} · ${formatDateTime(c.created_at)}`} action={<Pill status={c.status} />}>
      <ul className="sp-diff">{c.details.map((d) => <li key={d}>{d}</li>)}</ul>
      {c.reason && <p>Reason: {c.reason}</p>}
      {c.decided_by_name && (
        <p className="muted small">
          {words(c.status)} by {c.decided_by_name}, {formatDateTime(c.decided_at!)}
          {c.decision_note && `: ${c.decision_note}`}
        </p>
      )}
      {c.can_decide && (
        <Field label="Note (required to reject)">
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      )}
      <Problem error={act.error} />
      <div className="sp-actions">
        {c.can_decide && (
          <>
            <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate("approve")}>
              <CheckIcon className="btn-icon" /> Approve and apply
            </button>
            <button type="button" className="btn btn-danger" disabled={act.isPending || !note.trim()} onClick={() => act.mutate("reject")}>
              Reject
            </button>
          </>
        )}
        {c.can_cancel && (
          <button type="button" className="btn btn-outline" disabled={act.isPending} onClick={() => act.mutate("cancel")}>
            Withdraw request
          </button>
        )}
      </div>
    </Panel>
  );
}
