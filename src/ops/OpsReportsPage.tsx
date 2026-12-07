import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api, type ReportOut } from "@/api/client";
import { CalendarIcon, DownloadIcon } from "@/components/icons";
import { formatEnergy, formatNaira } from "@/lib/format";
import { METHOD_LABEL } from "@/ops/OpsSessionDetailPage";
import {
  ErrorState,
  errorText,
  formatChange,
  formatDateLong,
  formatNairaCompact,
  OpsPage,
  percentChange,
  Section,
  Skeletons,
  StatCard,
} from "@/ops/ui";

type Period = 1 | 7 | 30;

function todayIso(): string {
  // UTC, to match the server's reporting day (see REPORTING_TZ_NOTE).
  return new Date().toISOString().slice(0, 10);
}

/** Figma "07 — Daily Reports", widened to a week or a month on demand. */
export default function OpsReportsPage() {
  const [period, setPeriod] = useState<Period>(1);
  const [until, setUntil] = useState(todayIso());
  const chartDays = Math.max(7, period);

  const report = useQuery({
    queryKey: ["ops", "reports", period, until],
    queryFn: () => api.opsReports(period, until),
  });
  // The chart always shows at least a week, ending on the chosen day, so a
  // single day reads against the days around it — as in the design.
  const chart = useQuery({
    queryKey: ["ops", "reports", chartDays, until],
    queryFn: () => api.opsReports(chartDays, until),
    enabled: chartDays !== period,
  });
  const series = (chartDays === period ? report.data : chart.data)?.series ?? [];

  const exportCsv = useMutation({ mutationFn: () => api.opsExportReport(Math.max(period, 7), until) });

  const isToday = until === todayIso();
  const label =
    period === 1
      ? `${isToday ? "Today" : new Date(until).toLocaleDateString("en-GB", { weekday: "long" })} • ${formatDateLong(until)}`
      : `${period} days to ${formatDateLong(until)}`;
  const versus = period === 1 ? "vs day before" : `vs previous ${period} days`;

  return (
    <OpsPage
      title={period === 1 ? "Daily Reports" : "Reports"}
      subtitle="Track sessions, revenue and energy usage."
      action={
        <button type="button" className="btn btn-ghost btn-sm" disabled={exportCsv.isPending}
          onClick={() => exportCsv.mutate()}>
          <DownloadIcon className="btn-icon" />
          {exportCsv.isPending ? "Exporting…" : "CSV"}
        </button>
      }
    >
      <div className="reports-bar">
      <div className="segmented ops-seg" role="tablist" aria-label="Period">
        {([1, 7, 30] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={period === p}
            className={period === p ? "segment segment-on" : "segment"} onClick={() => setPeriod(p)}>
            {p === 1 ? "Day" : p === 7 ? "7 days" : "30 days"}
          </button>
        ))}
      </div>

      <label className="datepick">
        <CalendarIcon className="datepick-icon" />
        <span className="grow">{label}</span>
        <input
          type="date"
          value={until}
          max={todayIso()}
          aria-label="Report date"
          onChange={(e) => e.target.value && setUntil(e.target.value)}
        />
      </label>
      </div>
      {exportCsv.isError && <p className="error">{errorText(exportCsv.error)}</p>}

      {report.isLoading ? (
        <Skeletons count={3} height={90} />
      ) : report.error || !report.data ? (
        <ErrorState error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <ReportBody r={report.data} series={series} versus={versus} until={until} />
      )}
    </OpsPage>
  );
}

function ReportBody({
  r,
  series,
  versus,
  until,
}: {
  r: ReportOut;
  series: ReportOut["series"];
  versus: string;
  until: string;
}) {
  const sessions = formatChange(percentChange(r.sessions, r.previous_sessions), versus);
  const revenue = formatChange(percentChange(r.revenue_kobo, r.previous_revenue_kobo), versus);
  const energy = formatChange(percentChange(r.energy_wh, r.previous_energy_wh), versus);
  const mixTotal = Object.values(r.payment_mix).reduce((a, b) => a + b, 0);
  const top = r.by_station.slice(0, 5);

  return (
    <>
      <div className="stat-grid stat-grid-3">
        <StatCard label="Sessions" value={r.sessions} sub={sessions.text} tone={sessions.tone} />
        <StatCard label="Revenue" value={formatNairaCompact(r.revenue_kobo)} sub={revenue.text} tone={revenue.tone} />
        <StatCard label="Energy" value={formatEnergy(r.energy_wh)} sub={energy.text} tone={energy.tone} />
      </div>

      <Section title="Revenue overview" action={<span className="faint small">Last {series.length} days</span>}>
        <div className="card">
          <BarChart series={series} highlight={until} />
        </div>
      </Section>

      <div className="ops-two">
        <Section title="Top performing hubs">
          {top.length === 0 ? (
            <p className="muted small">No hubs in this period.</p>
          ) : (
            <div className="card card-flush">
              <ul className="ops-rows">
                {top.map((s, i) => (
                  <li key={s.station_id} className="ops-rowlink ops-rowstatic">
                    <span className="rank" aria-hidden="true">{i + 1}</span>
                    <span className="grow">
                      <span className="ops-row-title">{s.name}</span>
                      <span className="muted small block">
                        {s.sessions} {s.sessions === 1 ? "session" : "sessions"} · {formatEnergy(s.energy_wh)}
                      </span>
                    </span>
                    <strong>{formatNaira(s.revenue_kobo)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        <Section title="How customers paid">
          <div className="card stack">
            {mixTotal === 0 ? (
              <p className="muted small">No payments in this period.</p>
            ) : (
              Object.entries(r.payment_mix)
                .sort((a, b) => b[1] - a[1])
                .map(([method, kobo]) => (
                  <div key={method} className="mixrow">
                    <span className="row-between">
                      <span className="small">{METHOD_LABEL[method as keyof typeof METHOD_LABEL] ?? method}</span>
                      <span className="small">
                        {formatNaira(kobo)} <span className="faint">· {Math.round((kobo / mixTotal) * 100)}%</span>
                      </span>
                    </span>
                    <span className="meter meter-thin">
                      <span className="meter-fill" style={{ width: `${(kobo / mixTotal) * 100}%` }} />
                    </span>
                  </div>
                ))
            )}
            {r.payment_mix.cash ? (
              <p className="faint small">Cash is in operators’ hands until it is banked from the Wallet.</p>
            ) : null}
          </div>
        </Section>
      </div>

      <Section title="Impact">
        <div className="card">
          <div className="impact-grid">
            <Figure value={`${r.impact.energy_kwh.toFixed(1)} kWh`} label="Delivered" />
            <Figure value={`${r.impact.litres_displaced.toFixed(1)} L`} label="Diesel displaced" />
            <Figure value={`${r.impact.kg_co2_avoided.toFixed(1)} kg`} label="CO₂ avoided" />
            <Figure value={formatNaira(r.impact.naira_fuel_avoided * 100)} label="Fuel cost avoided" />
          </div>
          <p className="faint small ops-assumptions">{r.impact.assumptions}</p>
        </div>
      </Section>

      <p className="faint small center">{r.timezone_note}</p>
    </>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <span className="figure">
      <span className="figure-value">{value}</span>
      <span className="muted small">{label}</span>
    </span>
  );
}

/**
 * Daily revenue bars. The chosen day is drawn darker, as in the design; a
 * zero day keeps a visible baseline so an outage reads as a gap, not as
 * missing data.
 */
function BarChart({ series, highlight }: { series: ReportOut["series"]; highlight: string }) {
  const max = Math.max(1, ...series.map((d) => d.revenue_kobo));
  const dense = series.length > 10;
  return (
    <figure className="bars" aria-label="Revenue per day">
      <div className="bars-plot">
        {series.map((d) => {
          const h = (d.revenue_kobo / max) * 100;
          const date = new Date(`${d.day}T00:00:00Z`);
          const title = `${formatDateLong(date)}: ${formatNaira(d.revenue_kobo)} · ${d.sessions} sessions`;
          return (
            <div key={d.day} className="bars-col" title={title}>
              <span className="sr-only">{title}</span>
              <span className="bars-track">
                <span
                  className={`bars-bar${d.day === highlight ? " bars-bar-on" : ""}${d.revenue_kobo === 0 ? " bars-bar-zero" : ""}`}
                  style={{ height: `${Math.max(h, 1.5)}%` }}
                />
              </span>
              <span className="bars-label" aria-hidden="true">
                {dense
                  ? date.getUTCDate()
                  : date.toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" })}
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="faint small">
        Peak {formatNaira(max === 1 ? 0 : max)} · net of refunds, by day paid
      </figcaption>
    </figure>
  );
}
