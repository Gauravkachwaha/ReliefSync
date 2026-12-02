import React, { useState } from "react";
import { BarChart, ErrorState, Select, SegmentedControl, Skeleton, Sparkline, StatCard } from "../ui";

const PERIODS = [
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];
const SEVERITIES = [
  { value: "CRITICAL", label: "Critical", tone: "critical" },
  { value: "HIGH", label: "High", tone: "high" },
  { value: "MEDIUM", label: "Medium", tone: "medium" },
  { value: "LOW", label: "Low", tone: "low" },
];

const minutes = (value) => (value === null || value === undefined ? "—" : value < 1 ? "< 1 min" : `${value} min`);

/**
 * Operations metrics with period and severity filters. `useMetrics(params)` is
 * the data hook (NGO or platform scope); `extraFilters` adds scope-specific
 * controls such as an NGO picker.
 */
export function OperationsPanel({ useMetrics, extraParams = {}, extraFilters = null, title = "Operations" }) {
  const [period, setPeriod] = useState("7d");
  const [severity, setSeverity] = useState("");
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useMetrics({ period, severity, ...extraParams });

  const series = data?.offersPerDay || [];
  const sparkSummary = `Offers per day, last ${series.length} day${series.length === 1 ? "" : "s"}: ${series.map((p) => p.offers).join(", ")}`;

  return (
    <section aria-labelledby="ops-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 id="ops-heading" className="text-xl">
          {title}
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {extraFilters}
          <Select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)} className="sm:w-40">
            <option value="">All severities</option>
            {SEVERITIES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
          <SegmentedControl label="Period" value={period} onChange={setPeriod} options={PERIODS} className="sm:flex-nowrap" />
        </div>
      </div>

      {isError ? (
        <ErrorState message={error?.message || "We could not load operations metrics."} onRetry={refetch} />
      ) : (
        <div className={`flex flex-col gap-5 ${isPlaceholderData ? "opacity-60 transition-opacity" : ""}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)
            ) : (
              <>
                <StatCard label="Median response" value={minutes(data.offerResponse.p50Minutes)} hint={`${data.offerResponse.responded} responded offers`} />
                <StatCard label="Slowest 10%" value={minutes(data.offerResponse.p90Minutes)} hint="90th percentile" />
                <StatCard label="Overdue assignments" tone={data.overdueAssignments > 0 ? "high" : "default"} value={data.overdueAssignments} hint={`Open for over ${data.overdueAfterHours} hours`} />
                <StatCard label="Failed notifications" tone={data.failedNotifications > 0 ? "critical" : "default"} value={data.failedNotifications} hint={`In the last ${PERIODS.find((p) => p.value === period).label}`} />
              </>
            )}
          </div>

          {!isLoading && (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface p-5">
                <h3 className="eyebrow mb-3">Unresolved cases by severity</h3>
                {data.unresolvedTotal === 0 ? (
                  <p className="text-sm text-ink-secondary">{severity ? "No unresolved cases at this severity." : "No unresolved cases."}</p>
                ) : (
                  <BarChart label="Unresolved cases by severity" items={SEVERITIES.map((s) => ({ label: s.label, value: data.unresolvedBySeverity[s.value], tone: s.tone }))} />
                )}
              </div>
              <div className="rounded-lg border border-border bg-surface p-5">
                <h3 className="eyebrow mb-3">Offers per day</h3>
                {series.every((p) => p.offers === 0) ? (
                  <p className="text-sm text-ink-secondary">No offers in this period.</p>
                ) : (
                  <>
                    <Sparkline points={series.map((p) => ({ label: p.day, value: p.offers }))} summary={sparkSummary} width={240} height={56} className="h-14 w-full max-w-xs" />
                    <p className="mt-2 text-xs text-ink-muted">{sparkSummary}</p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default OperationsPanel;
