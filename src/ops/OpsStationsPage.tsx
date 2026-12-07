import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { api, type OpsStationOut } from "@/api/client";
import { BoltIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { PowerBadge, relativeTime } from "@/ops/PowerBadge";
import { EmptyState, ErrorState, Meter, OpsPage, Skeletons, StatusPill, useWhoami } from "@/ops/ui";

type Filter = "all" | "available" | "offline" | "closed";

function isOnline(s: OpsStationOut): boolean {
  return Boolean(s.telemetry?.is_online);
}

const FILTERS: { key: Filter; label: string; test: (s: OpsStationOut) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  {
    key: "available",
    label: "Available",
    test: (s) => s.is_active && isOnline(s) && s.outlets_available > 0,
  },
  { key: "offline", label: "Offline", test: (s) => !isOnline(s) },
  { key: "closed", label: "Closed", test: (s) => !s.is_active },
];

/** Figma "03 — Stations". */
export default function OpsStationsPage() {
  const { data: perms } = useWhoami();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ops", "stations"],
    queryFn: api.opsStations,
    refetchInterval: 30_000,
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const test = FILTERS.find((f) => f.key === filter)!.test;
    return (data ?? []).filter(
      (s) =>
        test(s) &&
        (!q || s.name.toLowerCase().includes(q) || (s.address ?? "").toLowerCase().includes(q)),
    );
  }, [data, query, filter]);

  const addButton = perms?.can_manage_stations ? (
    <Link to="/ops/stations/new" className="btn btn-primary btn-block ops-add">
      <PlusIcon className="btn-icon" /> Add new station
    </Link>
  ) : null;

  return (
    <OpsPage title="Stations" subtitle="Manage charging hubs and their availability.">
      <label className="searchbox">
        <SearchIcon className="searchbox-icon" />
        <span className="sr-only">Search stations</span>
        <input
          type="search"
          placeholder="Search stations"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      <div className="chips ops-filters" role="tablist" aria-label="Filter stations">
        {FILTERS.map((f) => {
          const count = (data ?? []).filter(f.test).length;
          if (f.key === "closed" && count === 0) return null;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={filter === f.key ? "chip chip-on" : "chip"}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {data && f.key !== "all" && <span className="chip-count">{count}</span>}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <Skeletons count={3} height={96} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={data?.length ? "No stations match" : "No stations yet"}
          action={data?.length ? undefined : addButton}
        >
          {data?.length ? "Try a different search or filter." : "Add your first hub to begin."}
        </EmptyState>
      ) : (
        <div className="ops-grid">
          {rows.map((s) => (
            <StationCard key={s.id} station={s} />
          ))}
        </div>
      )}

      {addButton && rows.length > 0 && <div className="ops-add-wrap">{addButton}</div>}
    </OpsPage>
  );
}

function StationCard({ station: s }: { station: OpsStationOut }) {
  const online = isOnline(s);
  return (
    <Link to={`/ops/stations/${s.id}`} className="card card-link hubcard2">
      <div className="row hubcard2-head">
        <span className="hubcard2-icon" aria-hidden="true">
          <BoltIcon />
        </span>
        <span className="grow">
          <span className="ops-row-title">{s.name}</span>
          <span className="muted small block">{s.address ?? "No address"}</span>
        </span>
        <StatusPill status={!s.is_active ? "Closed" : online ? "Online" : "Offline"} />
      </div>

      {online || !s.telemetry ? (
        <div className="hubcard2-foot">
          <span className="small muted">
            <strong className="text">{s.outlets_available}</strong> of {s.outlets_total} outlets
            available
            {s.outlets_faulty > 0 && <span className="text-bad"> · {s.outlets_faulty} faulty</span>}
          </span>
          <Meter value={s.outlets_available} total={s.outlets_total} />
        </div>
      ) : (
        <p className="small muted hubcard2-foot">
          Station is currently offline · last seen {relativeTime(s.telemetry.last_seen_at)}
        </p>
      )}
      {s.telemetry && online && (
        <div className="hubcard2-power">
          <PowerBadge source={s.telemetry.source} />
          {s.telemetry.battery_soc_pct != null && (
            <span className="faint small">Battery {s.telemetry.battery_soc_pct}%</span>
          )}
        </div>
      )}
    </Link>
  );
}
