import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { api } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { CounterIcon, SearchIcon, WarnIcon } from "@/components/icons";
import { formatEnergy, formatNaira, formatWhen } from "@/lib/format";
import { formatMinutes, PowerBadge, relativeTime } from "@/ops/PowerBadge";
import {
  ErrorState,
  formatChange,
  formatNairaCompact,
  OpsPage,
  percentChange,
  Section,
  Skeletons,
  StatCard,
  StatusPill,
} from "@/ops/ui";

// Re-exported for the pages that still import it from here.
export { OpsPage } from "@/ops/ui";

/** Figma "02 — Dashboard", plus the panels an operator actually acts on. */
export default function OpsDashboardPage() {
  const { user } = useAuth();
  // One request, polled. The dashboard is a wall display as much as a page —
  // somebody leaves it open on a second monitor — so it refreshes itself.
  const { data, isLoading, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["ops", "dashboard"],
    queryFn: api.opsDashboard,
    refetchInterval: 15_000,
  });

  const first = user?.full_name.split(" ")[0] ?? "there";
  const subtitle = `Hello, ${first}. Here’s your network at a glance.`;

  if (isLoading) {
    return (
      <OpsPage title="Dashboard" subtitle={subtitle}>
        <div className="stat-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 96 }} />
          ))}
        </div>
        <Skeletons count={3} />
      </OpsPage>
    );
  }
  if (error || !data) {
    return (
      <OpsPage title="Dashboard" subtitle={subtitle}>
        <ErrorState error={error} onRetry={() => refetch()} />
      </OpsPage>
    );
  }

  const o = data.overview;
  const busyHubs = data.stations.filter((s) => s.outlets_in_use > 0).length;
  const workingOutlets = o.outlets_total - o.outlets_faulty;
  const revenue = formatChange(
    percentChange(o.revenue_today_kobo, o.revenue_yesterday_kobo),
    "vs yesterday",
  );
  const generatorSites = data.stations.filter((s) => s.telemetry?.generator_running).length;

  return (
    <OpsPage title="Dashboard" subtitle={subtitle}>
      <div className="stat-grid">
        <StatCard
          label="Live hubs"
          value={o.stations_online}
          sub={
            o.stations_online < o.stations_total
              ? `${o.stations_total - o.stations_online} of ${o.stations_total} not reporting`
              : o.stations_added_30d > 0
                ? `+${o.stations_added_30d} this month`
                : `All ${o.stations_total} reporting`
          }
          tone={o.stations_online < o.stations_total ? "warn" : "ok"}
          to="/ops/stations"
        />
        <StatCard
          label="Active sessions"
          value={o.sessions_active}
          sub={
            o.sessions_active === 0
              ? "Nobody charging now"
              : `Across ${busyHubs} ${busyHubs === 1 ? "hub" : "hubs"}`
          }
          tone={o.sessions_active === 0 ? "muted" : "ok"}
          to="/ops/sessions"
        />
        <StatCard
          label="Active outlets"
          value={workingOutlets}
          sub={`${o.outlets_in_use} currently in use`}
          to="/ops/stations"
        />
        <StatCard
          label="Today’s revenue"
          value={formatNairaCompact(o.revenue_today_kobo)}
          sub={revenue.text}
          tone={revenue.tone}
          to="/ops/reports"
        />
      </div>

      <div className="row ops-quick">
        <Link to="/ops/counter" className="btn btn-secondary grow">
          <CounterIcon className="btn-icon" /> Walk-in booking
        </Link>
        <Link to="/ops/lookup" className="btn btn-ghost grow">
          <SearchIcon className="btn-icon" /> Find a PIN
        </Link>
      </div>

      {o.generator_minutes_today > 0 && (
        <div className="card ops-alert">
          <WarnIcon className="ops-alert-icon" />
          <span>
            <strong>{formatMinutes(o.generator_minutes_today)} of generator runtime today</strong>
            <span className="muted">
              {generatorSites > 0
                ? ` · ${generatorSites} ${generatorSites === 1 ? "hub is" : "hubs are"} running one now.`
                : " · none running right now."}{" "}
              Every minute is diesel the solar array did not cover.
            </span>
          </span>
        </div>
      )}

      <Section title="Station status" action={<Link to="/ops/stations" className="ops-more">View all</Link>}>
        <div className="card card-flush">
          <ul className="ops-rows">
            {data.stations.slice(0, 6).map((s) => {
              const online = s.telemetry?.is_online ?? false;
              return (
                <li key={s.id}>
                  <Link to={`/ops/stations/${s.id}`} className="ops-rowlink">
                    <span className={online ? "dot" : "dot dot-off"} aria-hidden="true" />
                    <span className="grow">
                      <span className="ops-row-title">{s.name}</span>
                      <span className="muted small block">{s.address ?? "No address"}</span>
                    </span>
                    {s.telemetry && (
                      <span className="wide-only">
                        <PowerBadge source={s.telemetry.source} />
                      </span>
                    )}
                    <StatusPill status={!s.is_active ? "Closed" : online ? "Online" : "Offline"} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="faint small center ops-synced">
          Last synced {relativeTime(new Date(dataUpdatedAt).toISOString())} · refreshes every 15 s
        </p>
      </Section>

      {data.attention.length > 0 && (
        <Section title="Needs attention">
          <div className="ops-list">
            {data.attention.map((a) => (
              <Link
                key={a.outlet_id}
                to={`/ops/stations/${a.station_id}`}
                className="card card-link ops-row"
              >
                <StatusPill status={a.status} />
                <span className="grow">
                  <strong>
                    {a.station_name} · {a.outlet_label}
                  </strong>
                  <span className="muted small block">
                    {a.reason ?? "No reason recorded"}
                    {a.since && ` · since ${relativeTime(a.since)}`}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <div className="ops-two">
        <Section title="Expected next">
          {data.upcoming.length === 0 ? (
            <p className="muted small">No confirmed bookings waiting to be redeemed.</p>
          ) : (
            <div className="card card-flush">
              <ul className="ops-rows">
                {data.upcoming.slice(0, 5).map((b) => (
                  <li key={b.id} className="ops-rowlink ops-rowstatic">
                    <span className="grow">
                      <span className="ops-row-title">{b.customer_name}</span>
                      <span className="muted small block">
                        {b.station_name} · {b.outlet_label}
                      </span>
                    </span>
                    <span className="ops-row-right">
                      <span className="small">{formatWhen(b.starts_at)}</span>
                      <span className="muted small block">{formatNaira(b.amount_kobo)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        <Section title="Today">
          <div className="card deflist">
            <div className="defrow">
              <span className="muted">Energy delivered</span>
              <strong>{formatEnergy(o.energy_today_wh)}</strong>
            </div>
            <div className="defrow">
              <span className="muted">Revenue (net of refunds)</span>
              <strong>{formatNaira(o.revenue_today_kobo)}</strong>
            </div>
            <div className="defrow">
              <span className="muted">Outlets available now</span>
              <strong>
                {o.outlets_available} / {o.outlets_total}
              </strong>
            </div>
            <div className="defrow">
              <span className="muted">Faulty or offline</span>
              <strong className={o.outlets_faulty ? "text-bad" : undefined}>
                {o.outlets_faulty}
              </strong>
            </div>
          </div>
        </Section>
      </div>
    </OpsPage>
  );
}
