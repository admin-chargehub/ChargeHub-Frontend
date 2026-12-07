import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { api, type PlanAdminOut } from "@/api/client";
import { PlusIcon } from "@/components/icons";
import { formatDuration, formatEnergy, formatNaira } from "@/lib/format";
import {
  ErrorState,
  errorText,
  MoneyInput,
  OpsPage,
  parseNairaToKobo,
  Sheet,
  Skeletons,
  StatusPill,
  useWhoami,
} from "@/ops/ui";

/**
 * Tariffs. Everyone with hub access can read them (the counter books on
 * them); only super admins change them. Existing bookings keep the price
 * they were sold at, so an edit here only affects the next customer.
 */
export default function OpsPlansPage() {
  const { data: perms } = useWhoami();
  const canEdit = perms?.can_manage_plans ?? false;
  const [editing, setEditing] = useState<PlanAdminOut | "new" | null>(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["ops", "plans"], queryFn: api.opsPlans });

  return (
    <OpsPage
      title="Plans & pricing"
      subtitle="What customers can buy, and what each plan allows at the socket."
      action={
        canEdit ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing("new")}>
            <PlusIcon className="btn-icon" /> New plan
          </button>
        ) : undefined
      }
    >
      {isLoading ? (
        <Skeletons count={3} height={92} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <div className="ops-grid">
          {(data ?? []).map((p) => (
            <button
              key={p.id}
              type="button"
              className={`card card-link plancard${p.is_active ? "" : " plancard-off"}`}
              disabled={!canEdit}
              onClick={() => setEditing(p)}
            >
              <span className="row-between">
                <span className="ops-row-title">{p.name}</span>
                {!p.is_active && <StatusPill status="Retired" tone="muted" />}
              </span>
              <span className="plancard-price">{formatNaira(p.price_kobo)}</span>
              <span className="muted small">
                {formatDuration(p.max_duration_minutes)} · up to {p.power_cap_w} W · {formatEnergy(p.energy_cap_wh)}
              </span>
              {p.recommended_devices && <span className="faint small">{p.recommended_devices}</span>}
              <span className="faint small">{p.bookings_count} bookings so far</span>
            </button>
          ))}
        </div>
      )}
      {!canEdit && <p className="faint small">Only a super admin can change pricing.</p>}
      {editing && <PlanSheet plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </OpsPage>
  );
}

function PlanSheet({ plan, onClose }: { plan: PlanAdminOut | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(plan?.name ?? "");
  const [price, setPrice] = useState(plan ? String(plan.price_kobo / 100) : "");
  const [minutes, setMinutes] = useState(String(plan?.max_duration_minutes ?? 60));
  const [power, setPower] = useState(String(plan?.power_cap_w ?? 200));
  const [energy, setEnergy] = useState(String(plan?.energy_cap_wh ?? 200));
  const [devices, setDevices] = useState(plan?.recommended_devices ?? "");
  const [active, setActive] = useState(plan?.is_active ?? true);

  const kobo = parseNairaToKobo(price);
  const body = {
    name: name.trim(),
    price_kobo: kobo,
    max_duration_minutes: Number(minutes),
    power_cap_w: Number(power),
    energy_cap_wh: Number(energy),
    recommended_devices: devices.trim() || null,
    is_active: active,
  };
  const save = useMutation({
    mutationFn: () => (plan ? api.opsUpdatePlan(plan.id, body) : api.opsCreatePlan(body)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ops", "plans"] });
      queryClient.invalidateQueries({ queryKey: ["plans"] });
      onClose();
    },
  });

  // Energy above what the power cap can deliver in the time is unreachable,
  // and almost always a typo in one of the three.
  const reachableWh = (Number(power) * Number(minutes)) / 60;
  const unreachable = Number(energy) > reachableWh;
  const valid = body.name.length >= 2 && kobo >= 0 && !Number.isNaN(kobo) &&
    body.max_duration_minutes >= 5 && body.power_cap_w >= 10 && body.energy_cap_wh >= 1;

  return (
    <Sheet
      title={plan ? `Edit ${plan.name}` : "New plan"}
      subtitle={plan?.bookings_count ? `${plan.bookings_count} past bookings keep the price they paid.` : undefined}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!valid || save.isPending}
          onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : plan ? "Save plan" : "Create plan"}
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          <span>Name</span>
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Price</span>
          <MoneyInput value={price} onChange={setPrice} />
        </label>
        <div className="row ops-coords">
          <label className="field grow">
            <span>Duration (min)</span>
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} />
          </label>
          <label className="field grow">
            <span>Power cap (W)</span>
            <input inputMode="numeric" value={power} onChange={(e) => setPower(e.target.value.replace(/\D/g, ""))} />
          </label>
        </div>
        <label className="field">
          <span>Energy cap (Wh)</span>
          <input inputMode="numeric" value={energy} onChange={(e) => setEnergy(e.target.value.replace(/\D/g, ""))} />
          {unreachable && (
            <span className="small text-warn">
              {power} W for {minutes} min can deliver at most {Math.floor(reachableWh)} Wh, so this cap is never reached.
            </span>
          )}
        </label>
        <label className="field">
          <span>Recommended for</span>
          <input value={devices} maxLength={160} placeholder="e.g. Phone, tablet, laptop"
            onChange={(e) => setDevices(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span>Offered to customers</span>
        </label>
        {save.isError && <p className="error" role="alert">{errorText(save.error)}</p>}
      </div>
    </Sheet>
  );
}
