import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api, type OpsSessionOut, type PaymentMethod } from "@/api/client";
import { CheckIcon, ReceiptIcon } from "@/components/icons";
import { formatCountdown, formatEnergy, formatNaira, formatWhen } from "@/lib/format";
import { useCountdown } from "@/lib/useCountdown";
import {
  ErrorState,
  errorText,
  formatDateTime,
  initials,
  MoneyInput,
  OpsPage,
  parseNairaToKobo,
  Section,
  Sheet,
  Skeletons,
  StatusPill,
} from "@/ops/ui";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  card: "Card",
  transfer: "Bank transfer",
  ussd: "USSD",
  wallet: "Wallet",
  cash: "Cash",
};

const END_REASON: Record<string, string> = {
  time_expired: "Paid time ran out",
  user_ended: "Ended by the customer",
  energy_cap: "Paid energy used up",
  power_cap: "Drew more than the plan allows",
  idle_timeout: "Nothing plugged in",
  fault: "Outlet taken out of service",
  operator_ended: "Ended by staff",
};

function useSession(id: string, live: boolean) {
  return useQuery({
    queryKey: ["ops", "session", id],
    queryFn: () => api.opsSession(id),
    refetchInterval: live ? 5_000 : false,
  });
}

/**
 * Figma "05 — Active Session" for a running session, "06 — End Session" for
 * a finished one. Same URL either way, so a link to a session stays valid
 * after it ends and simply shows the summary.
 */
export default function OpsSessionDetailPage() {
  const { sessionId = "" } = useParams();
  const [running, setRunning] = useState(true);
  const { data, isLoading, error, refetch } = useSession(sessionId, running);

  useEffect(() => {
    if (data) setRunning(data.status === "active");
  }, [data]);

  if (isLoading) {
    return (
      <OpsPage title="Session" back="/ops/sessions">
        <Skeletons count={3} height={120} />
      </OpsPage>
    );
  }
  if (error || !data) {
    return (
      <OpsPage title="Session" back="/ops/sessions">
        <ErrorState error={error} onRetry={() => refetch()} />
      </OpsPage>
    );
  }
  return data.status === "active" ? <ActiveSession s={data} /> : <EndedSession s={data} />;
}

function CustomerCard({ s }: { s: OpsSessionOut }) {
  const contact = s.customer_phone || s.customer_email || "Booked at the counter";
  return (
    <div className="card row custcard">
      <span className="avatar" aria-hidden="true">{initials(s.customer_name)}</span>
      <span className="grow">
        <span className="ops-row-title">{s.customer_name}</span>
        <span className="muted small block">{contact}</span>
        <span className="small block custcard-where">
          {s.outlet_label} • {s.station_name}
        </span>
      </span>
      {s.customer_phone && (
        <a className="btn btn-ghost btn-sm" href={`tel:${s.customer_phone}`}>
          Call
        </a>
      )}
    </div>
  );
}

function ActiveSession({ s }: { s: OpsSessionOut }) {
  const remaining = useCountdown(s.ends_at, s.server_now);
  const total = Math.max(1, (new Date(s.ends_at).getTime() - new Date(s.started_at).getTime()) / 1000);
  const elapsed = Math.min(total, total - remaining);
  const [extending, setExtending] = useState(false);
  const [ending, setEnding] = useState(false);

  // When the clock reaches zero the server ends the session on the next poll;
  // the page then flips to the summary by itself.
  const pct = elapsed / total;
  const energyPct = s.energy_cap_wh ? Math.min(1, s.energy_wh / s.energy_cap_wh) : 0;

  return (
    <OpsPage
      title="Active Session"
      subtitle="Monitor the customer’s current charging session."
      back="/ops/sessions"
    >
      <div className="split">
      <div className="split-main">
      <p className="ops-state-line">
        <StatusPill status="In progress" tone="info" />
        {s.power_w != null && <span className="muted small">Drawing {s.power_w} W</span>}
      </p>

      <CustomerCard s={s} />

      <div className="ring-wrap">
        <TimerRing progress={pct}>
          <span className="ring-time">{formatCountdown(elapsed)}</span>
          <span className="ring-cap">Time elapsed</span>
        </TimerRing>
      </div>
      </div>

      <div className="split-side">
      <Section title="Session details">
        <div className="card deflist">
          <Def label="Start time" value={formatWhen(s.started_at)} />
          <Def label="Time remaining" value={formatCountdown(remaining)} />
          <Def
            label="Energy consumed"
            value={`${formatEnergy(s.energy_wh)} of ${formatEnergy(s.energy_cap_wh)}`}
          />
          <div className="meter meter-thin" aria-hidden="true">
            <span className="meter-fill" style={{ width: `${Math.round(energyPct * 100)}%` }} />
          </div>
          <Def label="Plan" value={`${s.plan_name} · up to ${s.power_cap_w} W`} />
          <Def label="Current amount" value={formatNaira(s.amount_kobo)} strong />
          <Def label="Paid by" value={METHOD_LABEL[s.payment_method]} />
        </div>
        <p className="faint small">
          Flat prepaid price: the amount does not change with energy used.
        </p>
      </Section>

      <div className="row ops-actions">
        <button type="button" className="btn btn-primary grow" onClick={() => setExtending(true)}>
          Extend session
        </button>
        <button type="button" className="btn btn-outline grow" onClick={() => setEnding(true)}>
          End session
        </button>
      </div>
      </div>
      </div>

      {extending && <ExtendSheet s={s} onClose={() => setExtending(false)} />}
      {ending && <EndSheet s={s} onClose={() => setEnding(false)} />}
    </OpsPage>
  );
}

function TimerRing({ progress, children }: { progress: number; children: React.ReactNode }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring">
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r={r + 8} className="ring-halo" />
        <circle cx="80" cy="80" r={r} className="ring-track" />
        <circle
          cx="80"
          cy="80"
          r={r}
          className="ring-progress"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))}
          transform="rotate(-90 80 80)"
        />
      </svg>
      <span className="ring-inner">{children}</span>
    </div>
  );
}

function Def({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="defrow">
      <span className="muted">{label}</span>
      {strong ? <strong>{value}</strong> : <span>{value}</span>}
    </div>
  );
}

function ExtendSheet({ s, onClose }: { s: OpsSessionOut; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(15);
  const [reason, setReason] = useState("");
  const extend = useMutation({
    mutationFn: () => api.opsExtendSession(s.id, minutes, reason.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
    },
  });
  return (
    <Sheet
      title="Extend session"
      subtitle={`More time for ${s.customer_name} on ${s.outlet_label}. Refused if it would run into the next booking.`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={extend.isPending}
          onClick={() => extend.mutate()}>
          {extend.isPending ? "Extending…" : `Add ${minutes} minutes`}
        </button>
      }
    >
      <div className="stack">
        {/* Fixed amounts: at a counter with somebody waiting, "+15" is one tap. */}
        <div className="chips">
          {[15, 30, 60, 120].map((m) => (
            <button key={m} type="button" className={minutes === m ? "chip chip-on" : "chip"}
              onClick={() => setMinutes(m)}>
              +{m >= 60 ? `${m / 60} h` : `${m} min`}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Reason (optional)</span>
          <input value={reason} maxLength={200} placeholder="e.g. Outlet tripped for 10 minutes"
            onChange={(e) => setReason(e.target.value)} />
        </label>
        <p className="faint small">
          Extending does not take payment. Book a new session at the counter if they are paying for more time.
        </p>
        {extend.isError && <p className="error" role="alert">{errorText(extend.error)}</p>}
      </div>
    </Sheet>
  );
}

function EndSheet({ s, onClose }: { s: OpsSessionOut; onClose: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const end = useMutation({
    mutationFn: () => api.opsEndSession(s.id),
    onSuccess: (session) => {
      queryClient.setQueryData(["ops", "session", s.id], session);
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      onClose();
      navigate(`/ops/sessions/${s.id}`, { replace: true });
    },
  });
  return (
    <Sheet
      title="End this session?"
      subtitle="Power to the outlet is cut now. There is no undo."
      onClose={onClose}
      footer={
        <div className="row">
          <button type="button" className="btn btn-ghost grow" onClick={onClose}>
            Keep charging
          </button>
          <button type="button" className="btn btn-danger grow" disabled={end.isPending}
            onClick={() => end.mutate()}>
            {end.isPending ? "Ending…" : "End session"}
          </button>
        </div>
      }
    >
      <p className="small">
        {s.customer_name} paid a flat {formatNaira(s.amount_kobo)}. Ending early does not refund
        them automatically — record a refund from the receipt if one is owed.
      </p>
      {end.isError && <p className="error" role="alert">{errorText(end.error)}</p>}
    </Sheet>
  );
}

function EndedSession({ s }: { s: OpsSessionOut }) {
  const [receipt, setReceipt] = useState(false);
  return (
    <OpsPage title="End Session" subtitle="The charging session has ended." back="/ops/sessions" narrow>
      <div className="ended">
        <span className="ended-tick" aria-hidden="true">
          <CheckIcon />
        </span>
        <p className="ended-label">Session completed</p>
        <p className="muted small">{END_REASON[s.end_reason ?? ""] ?? "Ended"}</p>
      </div>

      <div className="card deflist">
        <Def label="Customer" value={s.customer_name} />
        <Def label="Outlet" value={`${s.outlet_label} · ${s.station_name}`} />
        <Def label="Duration" value={durationText(s)} />
        <Def label="Total energy" value={formatEnergy(s.energy_wh)} strong />
        <Def label="Total cost" value={formatNaira(s.amount_kobo)} strong />
        {s.refund_kobo > 0 && <Def label="Refunded" value={`−${formatNaira(s.refund_kobo)}`} />}
        <Def label="Payment method" value={METHOD_LABEL[s.payment_method]} />
      </div>

      <div className="stack ops-actions">
        <button type="button" className="btn btn-primary btn-block" onClick={() => setReceipt(true)}>
          <ReceiptIcon className="btn-icon" /> View receipt
        </button>
        <Link to={`/ops/stations/${s.station_id}`} className="btn btn-outline btn-block">
          Back to outlets
        </Link>
      </div>

      {receipt && <ReceiptSheet s={s} onClose={() => setReceipt(false)} />}
    </OpsPage>
  );
}

function durationText(s: OpsSessionOut): string {
  const end = new Date(s.ended_at ?? s.ends_at).getTime();
  const mins = Math.max(0, Math.round((end - new Date(s.started_at).getTime()) / 60000));
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

function ReceiptSheet({ s, onClose }: { s: OpsSessionOut; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [refunding, setRefunding] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const left = s.amount_kobo - s.refund_kobo;
  const kobo = parseNairaToKobo(amount);

  const refund = useMutation({
    mutationFn: () => api.opsRefund(s.booking_id, kobo, reason.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops"] });
      setRefunding(false);
      setAmount("");
      setReason("");
    },
  });

  return (
    <Sheet title="Receipt" subtitle={`Booking ${s.booking_id.slice(0, 8).toUpperCase()}`} onClose={onClose}>
      <div className="receipt-doc" id="receipt">
        <div className="receipt-doc-head">
          <strong>ChargeHub</strong>
          <span className="muted small">Limitless Power Solution Concepts</span>
        </div>
        <div className="deflist">
          <Def label="Customer" value={s.customer_name} />
          <Def label="Hub" value={s.station_name} />
          <Def label="Outlet" value={s.outlet_label} />
          <Def label="Plan" value={s.plan_name} />
          <Def label="Started" value={formatDateTime(s.started_at)} />
          <Def label="Ended" value={s.ended_at ? formatDateTime(s.ended_at) : "—"} />
          <Def label="Energy delivered" value={formatEnergy(s.energy_wh)} />
          <Def label="Paid" value={`${formatNaira(s.amount_kobo)} · ${METHOD_LABEL[s.payment_method]}`} />
          {s.paid_at && <Def label="Paid at" value={formatDateTime(s.paid_at)} />}
          {s.refund_kobo > 0 && <Def label="Refunded" value={`−${formatNaira(s.refund_kobo)}`} />}
          <Def label="Net" value={formatNaira(left)} strong />
        </div>
        {s.booked_by_staff && <p className="faint small">Booked at the counter.</p>}
      </div>

      <div className="row ops-actions no-print">
        <button type="button" className="btn btn-ghost grow" onClick={() => window.print()}>
          Print
        </button>
        {left > 0 && !refunding && (
          <button type="button" className="btn btn-ghost grow" onClick={() => setRefunding(true)}>
            Record refund
          </button>
        )}
      </div>

      {refunding && (
        <div className="refund no-print">
          <p className="small">
            Records money given back. It does not move it — hand over the cash or raise it with the
            payment provider. Up to {formatNaira(left)}.
          </p>
          <label className="field">
            <span>Amount</span>
            <MoneyInput value={amount} onChange={setAmount} autoFocus />
          </label>
          <label className="field">
            <span>Reason</span>
            <input value={reason} maxLength={200} placeholder="Why is this being refunded?"
              onChange={(e) => setReason(e.target.value)} />
          </label>
          {refund.isError && <p className="error">{errorText(refund.error)}</p>}
          <div className="row">
            <button type="button" className="btn btn-ghost grow" onClick={() => setRefunding(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger grow"
              disabled={refund.isPending || !(kobo > 0 && kobo <= left) || !reason.trim()}
              onClick={() => refund.mutate()}>
              {refund.isPending ? "Saving…" : "Record refund"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
