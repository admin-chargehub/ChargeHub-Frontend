import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/api/client";
import { formatWhen } from "@/lib/format";
import { EmptyState, ErrorState, OpsPage, Skeletons, useWhoami } from "@/ops/ui";

const GROUPS: { label: string; actions: string[] }[] = [
  { label: "Outlets & hubs", actions: ["outlet_status_changed", "station_activated", "station_deactivated",
    "station_created", "station_updated", "outlet_added", "outlet_updated", "outlet_removed"] },
  { label: "Sessions", actions: ["session_ended_by_operator", "session_extended"] },
  { label: "Money", actions: ["walk_in_booked", "booking_refunded", "payout_requested", "payout_decided", "wallet_credited"] },
  { label: "People & pricing", actions: ["staff_created", "staff_updated", "staff_password_reset",
    "customer_updated", "plan_created", "plan_updated"] },
];

/**
 * Every staff action, newest first. Append-only on the server; nothing here
 * can edit it. Hub-scoped staff see their own actions only.
 */
export default function OpsAuditPage() {
  const { data: perms } = useWhoami();
  const [group, setGroup] = useState<string>("");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "audit"],
    queryFn: () => api.opsAudit(),
  });

  const actions = GROUPS.find((g) => g.label === group)?.actions;
  const rows = (data ?? []).filter((e) => !actions || actions.includes(e.action));

  return (
    <OpsPage
      title="Audit trail"
      subtitle={perms && !perms.all_stations ? "Your own actions." : "Who changed what, and when."}
    >
      <div className="chips ops-filters">
        <button type="button" className={group === "" ? "chip chip-on" : "chip"} onClick={() => setGroup("")}>
          All
        </button>
        {GROUPS.map((g) => (
          <button key={g.label} type="button" className={group === g.label ? "chip chip-on" : "chip"}
            onClick={() => setGroup(g.label)}>
            {g.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Skeletons count={6} height={52} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nothing recorded yet" />
      ) : (
        <div className="card">
          <ol className="trail">
            {rows.map((e) => (
              <li key={e.id} className="trail-item">
                <span className="trail-dot" aria-hidden="true" />
                <span className="trail-body">
                  <span className="trail-summary">{e.summary}</span>
                  <span className="faint small block">
                    {e.actor_email} · {formatWhen(e.at)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </OpsPage>
  );
}
