import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";

import { api, type OpsSessionOut } from "@/api/client";
import { SearchIcon } from "@/components/icons";
import { formatCountdown, formatEnergy, formatNaira, formatWhen } from "@/lib/format";
import { EmptyState, ErrorState, initials, OpsPage, Skeletons, StatusPill, useWhoami } from "@/ops/ui";

type Tab = "active" | "completed" | "all";

/**
 * Every session in scope. Not a screen in the design — the Sessions tab
 * exists there but only its "Active Session" detail was drawn — so this is
 * the list that gets an operator to that detail.
 */
export default function OpsSessionsPage() {
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const [stationId, setStationId] = useState("");
  const q = useDeferredValue(query.trim());
  const { data: perms } = useWhoami();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "sessions", { tab, q, stationId }],
    queryFn: () =>
      api.opsSessions({
        status: tab === "all" ? undefined : tab,
        q: q || undefined,
        stationId: stationId || undefined,
        limit: 100,
      }),
    refetchInterval: tab === "active" ? 10_000 : false,
  });

  return (
    <OpsPage title="Sessions" subtitle="Who is charging, where, and for how long.">
      <div className="segmented ops-seg" role="tablist" aria-label="Session status">
        {(["active", "completed", "all"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t}
            className={tab === t ? "segment segment-on" : "segment"} onClick={() => setTab(t)}>
            {t === "active" ? "Live" : t === "completed" ? "Completed" : "All"}
          </button>
        ))}
      </div>

      <div className="row ops-toolbar">
        <label className="searchbox grow">
          <SearchIcon className="searchbox-icon" />
          <span className="sr-only">Search by customer</span>
          <input type="search" placeholder="Customer name, email or phone" value={query}
            onChange={(e) => setQuery(e.target.value)} />
        </label>
        {perms && perms.stations.length > 1 && (
          <select className="ops-select" value={stationId} aria-label="Station"
            onChange={(e) => setStationId(e.target.value)}>
            <option value="">All hubs</option>
            {perms.stations.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      {isLoading ? (
        <Skeletons count={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState title={tab === "active" ? "Nobody is charging right now" : "No sessions found"}>
          {tab === "active" ? "Live sessions appear here the moment a PIN is redeemed." : "Try a different search."}
        </EmptyState>
      ) : (
        <div className="card card-flush">
          <ul className="ops-rows">
            {data.map((s) => (
              <li key={s.id}>
                <SessionRow session={s} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </OpsPage>
  );
}

function SessionRow({ session: s }: { session: OpsSessionOut }) {
  const running = s.status === "active";
  // Remaining time comes from the server's clock, so a laptop with the wrong
  // time does not show an operator the wrong countdown.
  const remaining = (new Date(s.ends_at).getTime() - new Date(s.server_now).getTime()) / 1000;
  return (
    <Link to={`/ops/sessions/${s.id}`} className="ops-rowlink">
      <span className="avatar avatar-sm" aria-hidden="true">{initials(s.customer_name)}</span>
      <span className="grow">
        <span className="ops-row-title">{s.customer_name}</span>
        <span className="muted small block">
          {s.outlet_label} · {s.station_name}
        </span>
        <span className="faint small block">
          {running ? `Started ${formatWhen(s.started_at)}` : `Ended ${formatWhen(s.ended_at ?? s.ends_at)}`}
          {" · "}
          {formatEnergy(s.energy_wh)}
        </span>
      </span>
      <span className="ops-row-right">
        {running ? (
          <span className="ops-clock">{formatCountdown(remaining)}</span>
        ) : (
          <StatusPill status="completed" />
        )}
        <span className="muted small block">{formatNaira(s.amount_kobo - s.refund_kobo)}</span>
      </span>
    </Link>
  );
}
