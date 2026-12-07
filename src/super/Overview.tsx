/** Dashboard and System Monitoring. */

import { Link } from "react-router-dom";

import { BoltIcon, ChevronRightIcon, GaugeIcon, ReportsIcon, StationsIcon, SystemIcon, WarnIcon } from "@/components/icons";
import { formatDateTime } from "@/ops/ui";
import { portal } from "@/super/api";
import {
  DataTable,
  HourBars,
  Loaded,
  Page,
  Panel,
  Pill,
  ServiceList,
  Stat,
  Stats,
  uptimeText,
  useCan,
  useLive,
} from "@/super/ui";

const QUICK = [
  ["incidents", "/super/incidents", "Open incident queue"],
  ["releases", "/super/releases", "Review pending releases"],
  ["team", "/super/team", "Manage team access"],
  ["audit", "/super/audit", "View audit trail"],
] as const;

export function DashboardPage() {
  const query = useLive(["dashboard"], portal.dashboard);
  const can = useCan();
  const quick = QUICK.filter(([area]) => can(area));
  return (
    <Page
      title="Super Admin Dashboard"
      lede="Platform health, operations and technical activity at a glance."
      crumb="Dashboard"
    >
      <Loaded query={query}>
        {(d) => {
          const up = uptimeText(d.uptime);
          const down = d.hubs_total - d.hubs_online;
          return (
            <>
              <Stats>
                <Stat Icon={GaugeIcon} tone={d.uptime.percent === null ? "muted" : d.uptime.percent >= 99.5 ? "ok" : "warn"}
                  label="Platform uptime" value={up.value} sub={up.sub} />
                <Stat Icon={StationsIcon} tone={down ? "warn" : "ok"} label="Online hubs"
                  value={`${d.hubs_online} / ${d.hubs_total}`}
                  sub={down ? `${down} need${down === 1 ? "s" : ""} attention` : "All open hubs reporting"} />
                <Stat Icon={BoltIcon} label="Connected devices" value={d.devices_total}
                  sub={d.devices_total ? `${Math.round((100 * d.devices_reachable) / d.devices_total)}% reachable` : "None registered"} />
                <Stat Icon={WarnIcon} tone={d.incidents_critical ? "bad" : d.incidents_open ? "warn" : "ok"}
                  label="Open incidents" value={d.incidents_open}
                  sub={d.incidents_critical ? `${d.incidents_critical} critical` : "None critical"} />
              </Stats>
              <div className="sp-split sp-split-even">
                <Panel title="Platform service health">
                  <ServiceList services={d.services} />
                </Panel>
                <Panel title="System activity" sub="Requests per hour, last 24 hours">
                  <HourBars label="Requests per hour" points={d.activity} value={(p) => p.requests}
                    format={(n) => `${n.toLocaleString()} requests`} />
                </Panel>
              </div>
              <div className="sp-split">
                {can("audit") ? (
                  <Panel title="Recent critical events">
                    <DataTable label="Recent critical events" rows={d.events}
                      empty="No warnings or critical events recorded."
                      columns={[
                        { label: "Event", render: (e) => e.summary },
                        { label: "Who", render: (e) => e.actor_email },
                        { label: "Time", render: (e) => formatDateTime(e.at) },
                        { label: "Severity", render: (e) => <Pill status={e.severity} /> },
                      ]} />
                  </Panel>
                ) : null}
                {quick.length > 0 && (
                  <Panel title="Quick actions">
                    <div className="sp-quick">
                      {quick.map(([, to, label]) => (
                        <Link key={to} to={to}>
                          {label} <ChevronRightIcon />
                        </Link>
                      ))}
                    </div>
                  </Panel>
                )}
              </div>
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

export function MonitoringPage() {
  const query = useLive(["monitoring"], portal.monitoring);
  return (
    <Page
      title="System Monitoring & Performance"
      lede="Availability, infrastructure load and response times, measured by the API itself."
      crumb="Monitoring"
      note="Uptime is the share of minutes in which the API recorded a sample. A minute with none counts as down."
    >
      <Loaded query={query}>
        {(m) => {
          const up = uptimeText(m.uptime);
          const slow = m.p95_ms !== null && m.p95_ms > m.p95_target_ms;
          return (
            <>
              <Stats>
                <Stat Icon={GaugeIcon} tone={m.uptime.percent === null ? "muted" : m.uptime.percent >= 99.5 ? "ok" : "warn"}
                  label="System uptime" value={up.value} sub={up.sub} />
                <Stat Icon={SystemIcon} tone={m.cpu_pct > 85 ? "warn" : "info"} label="CPU usage"
                  value={`${Math.round(m.cpu_pct)}%`} sub="Alerts above 85%" />
                <Stat Icon={BoltIcon} tone={m.memory_pct > 90 ? "warn" : "info"} label="Memory usage"
                  value={`${Math.round(m.memory_pct)}%`} sub="Alerts above 90%" />
                <Stat Icon={ReportsIcon} tone={m.p95_ms === null ? "muted" : slow ? "warn" : "ok"}
                  label="API response time (p95)"
                  value={m.p95_ms === null ? "—" : `${Math.round(m.p95_ms)} ms`}
                  sub={`Target below ${m.p95_target_ms} ms`} />
              </Stats>
              <div className="sp-split sp-split-even">
                <Panel title="Service status">
                  <ServiceList services={m.services} />
                </Panel>
                <Panel title="CPU usage" sub="Hourly average, last 12 hours">
                  <HourBars label="CPU usage per hour" points={m.hours} value={(p) => p.cpu_pct}
                    format={(n) => `${n}%`} ceiling={100} limit={85} />
                </Panel>
              </div>
              <Panel title="Recent performance alerts" sub="Worst minute per hour, last 24 hours">
                <DataTable label="Performance alerts" empty="Nothing over its threshold in the last 24 hours."
                  rows={m.alerts.map((a) => ({ ...a, id: a.at + a.metric }))}
                  columns={[
                    { label: "Metric", render: (a) => a.metric },
                    { label: "Time", render: (a) => formatDateTime(a.at) },
                    { label: "Observed", render: (a) => a.observed },
                    { label: "Threshold", render: (a) => a.threshold },
                  ]} />
              </Panel>
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}
