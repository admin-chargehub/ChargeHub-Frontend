import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  api,
  type OpsOutletOut,
  type OpsSessionOut,
  type OpsStationDetailOut,
  type OutletStatus,
} from "@/api/client";
import { EditIcon, PlusIcon } from "@/components/icons";
import { formatCountdown } from "@/lib/format";
import { PowerPanel, relativeTime } from "@/ops/PowerBadge";
import {
  ErrorState,
  errorText,
  OpsPage,
  Section,
  Sheet,
  Skeletons,
  StatCard,
  StatusPill,
  useWhoami,
} from "@/ops/ui";

/** Only the statuses the server will accept by hand — see Outlet.OPERATOR_SETTABLE. */
const SETTABLE: { value: OutletStatus; label: string; help: string }[] = [
  { value: "available", label: "Back in service", help: "Clears the recorded reason" },
  { value: "fault", label: "Faulty", help: "Broken — needs a technician" },
  { value: "maintenance", label: "Maintenance", help: "Deliberately out of service" },
  { value: "offline", label: "Offline", help: "Not responding to the gateway" },
];

const OUTLET_PREVIEW = 8;

/** Figma "04 — UI Hub & Outlets". */
export default function OpsStationDetailPage() {
  const { stationId = "" } = useParams();
  const { data: perms } = useWhoami();
  const [editing, setEditing] = useState<OpsOutletOut | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const [closing, setClosing] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "station", stationId],
    queryFn: () => api.opsStation(stationId),
    enabled: Boolean(stationId),
    refetchInterval: 15_000,
  });
  const live = useQuery({
    queryKey: ["ops", "sessions", { stationId, active: true }],
    queryFn: () => api.opsSessions({ stationId, activeOnly: true }),
    enabled: Boolean(stationId),
    refetchInterval: 15_000,
  });

  if (isLoading) {
    return (
      <OpsPage title="Hub" back="/ops/stations">
        <Skeletons count={4} height={88} />
      </OpsPage>
    );
  }
  if (error || !data) {
    return (
      <OpsPage title="Hub" back="/ops/stations">
        <ErrorState error={error} onRetry={() => refetch()} />
      </OpsPage>
    );
  }

  const online = data.telemetry?.is_online ?? false;
  const sessionByOutlet = new Map((live.data ?? []).map((s) => [s.outlet_id, s]));
  const outlets = showAll ? data.outlets : data.outlets.slice(0, OUTLET_PREVIEW);
  const canManage = perms?.can_manage_stations ?? false;

  return (
    <OpsPage
      title={data.name}
      subtitle={data.address ?? undefined}
      back="/ops/stations"
      action={
        canManage ? (
          <Link to={`/ops/stations/${data.id}/edit`} className="btn btn-ghost btn-sm">
            <EditIcon className="btn-icon" /> Edit
          </Link>
        ) : undefined
      }
    >
      <div className="hubhero">
        <span className="grow">
          <span className="hubhero-name">{data.name}</span>
          <span className="hubhero-sub">
            {data.is_active ? "Open to customers" : "Closed — hidden from the customer app"}
          </span>
        </span>
        <StatusPill status={!data.is_active ? "Closed" : online ? "Online" : "Offline"} />
      </div>

      <div className="stat-grid">
        <StatCard label="Total outlets" value={data.outlets_total} sub="Across this hub" />
        <StatCard label="Available" value={data.outlets_available} sub="Ready to use" />
        <StatCard
          label="In use"
          value={data.outlets_in_use}
          sub={data.outlets_reserved ? `${data.outlets_reserved} reserved` : "Active sessions"}
        />
        <StatCard
          label="Faulty"
          value={data.outlets_faulty}
          sub={data.outlets_faulty ? "Needs attention" : "None"}
          tone={data.outlets_faulty ? "bad" : "muted"}
        />
      </div>

      <div className="split split-hub">
      <div className="split-main">
      <Section
        title="Outlets"
        action={
          data.outlets.length > OUTLET_PREVIEW ? (
            <button type="button" className="ops-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `View all ${data.outlets.length}`}
            </button>
          ) : undefined
        }
      >
        <div className="card card-flush">
          <ul className="ops-rows">
            {outlets.map((o) => {
              const session = sessionByOutlet.get(o.id);
              return (
                <li key={o.id}>
                  <button type="button" className="ops-rowlink" onClick={() => setEditing(o)}>
                    <span className={`dot dot-${o.status}`} aria-hidden="true" />
                    <span className="grow">
                      <span className="ops-row-title">Outlet {o.label ?? o.index}</span>
                      <span className="muted small block">
                        {session
                          ? `${session.customer_name} · ${formatCountdown(
                              (new Date(session.ends_at).getTime() - Date.now()) / 1000,
                            )} left`
                          : o.fault_reason
                            ? o.fault_reason
                            : `Standard charging outlet · ${o.max_power_w} W`}
                      </span>
                    </span>
                    <StatusPill status={o.status === "in_use" ? "In use" : o.status} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="row ops-inline-actions">
          {canManage && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>
              <PlusIcon className="btn-icon" /> Add outlets
            </button>
          )}
          <span className="faint small">Tap an outlet to change its status.</span>
        </div>
      </Section>

      </div>
      <div className="split-side">
      <Section title="Power">
        <div className="card">
          <PowerPanel telemetry={data.telemetry} />
        </div>
      </Section>

      <Section title="Hub access">
        <div className="card row-between ops-access">
          <span>
            <strong>{data.is_active ? "Open" : "Closed"}</strong>
            <span className="muted small block">
              {data.is_active
                ? "Customers can find and book this hub."
                : "Hidden from customers. Running sessions are unaffected."}
            </span>
          </span>
          {data.is_active ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setClosing(true)}>
              Close hub
            </button>
          ) : (
            <OpenHubButton id={data.id} />
          )}
        </div>
      </Section>

      </div>
      </div>

      {editing && (
        <OutletSheet
          station={data}
          outlet={editing}
          session={sessionByOutlet.get(editing.id)}
          canManage={canManage}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && <AddOutletsSheet station={data} onClose={() => setAdding(false)} />}
      {closing && <CloseHubSheet station={data} onClose={() => setClosing(false)} />}
    </OpsPage>
  );
}

function OpenHubButton({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const open = useMutation({
    mutationFn: () => api.opsSetStationActive(id, true),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ops"] }),
  });
  return (
    <button type="button" className="btn btn-primary btn-sm" disabled={open.isPending}
      onClick={() => open.mutate()}>
      {open.isPending ? "Opening…" : "Open hub"}
    </button>
  );
}

function CloseHubSheet({ station, onClose }: { station: OpsStationDetailOut; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const close = useMutation({
    mutationFn: () => api.opsSetStationActive(station.id, false, reason.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });
  return (
    <Sheet
      title={`Close ${station.name}?`}
      subtitle="It disappears from the customer app straight away. People charging now keep their session."
      onClose={onClose}
      footer={
        <div className="row">
          <button type="button" className="btn btn-ghost grow" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger grow"
            disabled={!reason.trim() || close.isPending} onClick={() => close.mutate()}>
            {close.isPending ? "Closing…" : "Close hub"}
          </button>
        </div>
      }
    >
      <label className="field">
        <span>Reason</span>
        <input value={reason} maxLength={200} autoFocus placeholder="e.g. Kiosk rewiring"
          onChange={(e) => setReason(e.target.value)} />
      </label>
      {close.isError && <p className="error">{errorText(close.error)}</p>}
    </Sheet>
  );
}

function AddOutletsSheet({ station, onClose }: { station: OpsStationDetailOut; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState(1);
  const [power, setPower] = useState(500);
  const room = 50 - station.outlets_total;
  const add = useMutation({
    mutationFn: () => api.opsAddOutlets(station.id, { count, max_power_w: power, label_prefix: "A" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });
  return (
    <Sheet
      title="Add outlets"
      subtitle={`${station.name} has ${station.outlets_total}. A gateway addresses up to 50.`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block"
          disabled={add.isPending || count < 1 || count > room} onClick={() => add.mutate()}>
          {add.isPending ? "Adding…" : `Add ${count} outlet${count === 1 ? "" : "s"}`}
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>How many</span>
          <span className="stepper">
            <button type="button" onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="Fewer">−</button>
            <input inputMode="numeric" value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(room, Number(e.target.value) || 1)))} />
            <button type="button" onClick={() => setCount((n) => Math.min(room, n + 1))} aria-label="More">+</button>
          </span>
        </label>
        <label className="field">
          <span>Maximum power</span>
          <select value={power} onChange={(e) => setPower(Number(e.target.value))}>
            <option value={200}>200 W</option>
            <option value={500}>500 W</option>
            <option value={1000}>1,000 W</option>
            <option value={2300}>2,300 W</option>
          </select>
        </label>
        {add.isError && <p className="error">{errorText(add.error)}</p>}
      </div>
    </Sheet>
  );
}

function OutletSheet({
  station,
  outlet,
  session,
  canManage,
  onClose,
}: {
  station: OpsStationDetailOut;
  outlet: OpsOutletOut;
  session: OpsSessionOut | undefined;
  canManage: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"status" | "details">("status");
  const [status, setStatus] = useState<OutletStatus>(
    outlet.status === "available" ? "fault" : "available",
  );
  const [reason, setReason] = useState(outlet.fault_reason ?? "");
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [label, setLabel] = useState(outlet.label ?? "");
  const [power, setPower] = useState(outlet.max_power_w);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const done = () => {
    queryClient.invalidateQueries({ queryKey: ["ops"] });
    onClose();
  };

  const outOfService = status !== "available";
  const save = useMutation({
    mutationFn: (force: boolean) =>
      api.opsSetOutlet(outlet.id, { status, reason: reason || null, force }),
    onSuccess: done,
    onError: (err) => {
      const text = errorText(err, "Could not update");
      // A 409 means a live session is in the way. That is a second, heavier
      // decision to offer, not an error to dismiss.
      if (/session is running/i.test(text)) {
        setConflict(true);
        setMessage(null);
      } else setMessage(text);
    },
  });
  const update = useMutation({
    mutationFn: () => api.opsUpdateOutlet(outlet.id, { label: label.trim() || null, max_power_w: power }),
    onSuccess: done,
    onError: (err) => setMessage(errorText(err)),
  });
  const remove = useMutation({
    mutationFn: () => api.opsRemoveOutlet(outlet.id),
    onSuccess: done,
    onError: (err) => {
      setConfirmRemove(false);
      setMessage(errorText(err));
    },
  });

  const name = `Outlet ${outlet.label ?? outlet.index}`;

  return (
    <Sheet
      title={name}
      subtitle={
        <>
          {station.name} · currently <strong>{outlet.status.replace("_", " ")}</strong>
          {outlet.status_changed_at && ` since ${relativeTime(outlet.status_changed_at)}`}
        </>
      }
      onClose={onClose}
    >
      {session && (
        <button type="button" className="card card-link ops-livecard"
          onClick={() => navigate(`/ops/sessions/${session.id}`)}>
          <span className="grow">
            <strong>{session.customer_name}</strong> is charging
            <span className="muted small block">
              {formatCountdown((new Date(session.ends_at).getTime() - Date.now()) / 1000)} left ·
              view session
            </span>
          </span>
        </button>
      )}

      {canManage && (
        <div className="segmented ops-seg" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "status"}
            className={tab === "status" ? "segment segment-on" : "segment"} onClick={() => setTab("status")}>
            Status
          </button>
          <button type="button" role="tab" aria-selected={tab === "details"}
            className={tab === "details" ? "segment segment-on" : "segment"} onClick={() => setTab("details")}>
            Details
          </button>
        </div>
      )}

      {tab === "status" ? (
        <div className="stack">
          {outlet.fault_reason && (
            <p className="muted small">Recorded reason: {outlet.fault_reason}</p>
          )}
          <div className="stack">
            {SETTABLE.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={status === opt.value ? "plan plan-on" : "plan"}
                aria-pressed={status === opt.value}
                onClick={() => {
                  setStatus(opt.value);
                  setConflict(false);
                }}
              >
                <span className="grow">
                  <span className="plan-name">{opt.label}</span>
                  <span className="plan-sub muted">{opt.help}</span>
                </span>
              </button>
            ))}
          </div>
          {outOfService && (
            <label className="field">
              <span>Reason</span>
              <input value={reason} maxLength={200} placeholder="What is wrong with it?"
                onChange={(e) => setReason(e.target.value)} />
              <span className="faint small">
                Required. The next person to look at this outlet sees only what you write here.
              </span>
            </label>
          )}
          {conflict && (
            <div className="ops-conflict" role="alert">
              <strong>Someone is charging on this outlet.</strong>
              <p className="small">
                Taking it out of service ends their session now. They paid a flat price, so ending
                early does not refund them — tell them first if you can.
              </p>
            </div>
          )}
          {message && <p className="error" role="alert">{message}</p>}
          <button
            type="button"
            className={conflict ? "btn btn-danger btn-block" : "btn btn-primary btn-block"}
            disabled={save.isPending || (outOfService && !reason.trim()) || status === outlet.status && !outOfService}
            onClick={() => save.mutate(conflict)}
          >
            {save.isPending ? "Saving…" : conflict ? "End session and take out of service" : "Save status"}
          </button>
        </div>
      ) : (
        <div className="stack">
          <label className="field">
            <span>Label</span>
            <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
            <span className="faint small">
              What customers and staff see. The gateway still addresses it as position {outlet.index}.
            </span>
          </label>
          <label className="field">
            <span>Maximum power (W)</span>
            <input inputMode="numeric" value={power}
              onChange={(e) => setPower(Number(e.target.value.replace(/\D/g, "")) || 0)} />
          </label>
          {message && <p className="error" role="alert">{message}</p>}
          <button type="button" className="btn btn-primary btn-block"
            disabled={update.isPending || power < 10 || power > 3680 || !label.trim()}
            onClick={() => update.mutate()}>
            {update.isPending ? "Saving…" : "Save details"}
          </button>
          {confirmRemove ? (
            <div className="ops-conflict">
              <strong>Remove {name}?</strong>
              <p className="small">Only possible if it has never been booked.</p>
              <div className="row">
                <button type="button" className="btn btn-ghost grow" onClick={() => setConfirmRemove(false)}>
                  Keep
                </button>
                <button type="button" className="btn btn-danger grow" disabled={remove.isPending}
                  onClick={() => remove.mutate()}>
                  {remove.isPending ? "Removing…" : "Remove"}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn-quiet btn-block text-bad" onClick={() => setConfirmRemove(true)}>
              Remove outlet
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
