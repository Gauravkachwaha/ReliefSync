import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { Badge, DataTable, ErrorState, InlineAlert, KeyValue, PageHeader, Select } from "../../components/ui";
import { OperationsPanel, StatStrip } from "../../components/domain";
import { useAdminOperations, useAnalytics, useSystemHealth } from "../../hooks/api/useSuperAdmin";
import { usePublicNgos } from "../../hooks/api/usePublic";
import { formatDateTime } from "../../utils/format";

const ms = (value) => (Number.isFinite(value) && value > 0 ? `${Math.round(value)} ms` : "—");

function SystemHealth() {
  const { data, isLoading, isError, error, refetch } = useSystemHealth();

  if (isError) return <ErrorState title="System health is unavailable" message={error?.message} onRetry={refetch} />;

  const queueColumns = [
    { key: "name", header: "Queue", cell: (q) => <span className="font-medium capitalize">{q.name}</span> },
    { key: "state", header: "State", cell: (q) => <Badge tone={q.available ? "success" : "critical"} label={q.available ? "Reachable" : "Unavailable"} /> },
    { key: "waiting", header: "Waiting", align: "right", cell: (q) => <span className="tabular">{q.counts?.waiting ?? "—"}</span> },
    { key: "active", header: "Active", align: "right", priority: 2, cell: (q) => <span className="tabular">{q.counts?.active ?? "—"}</span> },
    { key: "delayed", header: "Delayed", align: "right", priority: 2, cell: (q) => <span className="tabular">{q.counts?.delayed ?? "—"}</span> },
    { key: "failed", header: "Failed", align: "right", cell: (q) => <span className={`tabular ${q.counts?.failed > 0 ? "font-semibold text-critical" : ""}`}>{q.counts?.failed ?? "—"}</span> },
  ];

  return (
    <section aria-labelledby="health-heading" className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <h2 id="health-heading" className="text-xl">
          System health
        </h2>
        {data?.generatedAt && <span className="text-xs text-ink-muted">Updated {formatDateTime(data.generatedAt)} · refreshes every 30 s</span>}
      </div>

      {data?.stalled?.length > 0 ? (
        <InlineAlert tone="warning" title={`${data.stalled.length} thing${data.stalled.length > 1 ? "s" : ""} need a look`}>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {data.stalled.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </InlineAlert>
      ) : (
        data && <InlineAlert tone="success" title="Nothing is stalled" />
      )}

      <DataTable caption="Background queues" columns={queueColumns} rows={data?.queues || []} loading={isLoading} skeletonRows={2} getRowKey={(q) => q.name} />

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="eyebrow mb-2">AI service (since this API instance started)</h3>
          <KeyValue
            columns={2}
            items={[
              { label: "Typical latency (p50)", value: ms(data?.ai?.p50Ms) },
              { label: "Slow latency (p95)", value: ms(data?.ai?.p95Ms) },
              { label: "Timeouts", value: data?.ai?.timeouts ?? 0 },
              { label: "Failures", value: data?.ai?.failures ?? 0 },
            ]}
          />
        </div>
        <div>
          <h3 className="eyebrow mb-2">API errors</h3>
          <KeyValue
            columns={2}
            items={[
              { label: "Requests (recent window)", value: data?.api?.requests ?? 0 },
              { label: "Server error rate", value: data?.api?.requests ? `${(data.api.rate * 100).toFixed(1)}%` : "—" },
              { label: "Stuck notifications", value: data?.stuckNotifications ?? 0 },
            ]}
          />
        </div>
      </div>
    </section>
  );
}

export default function Analytics() {
  const [ngoId, setNgoId] = useState("");
  const { data: ngos } = usePublicNgos();
  const { data, isLoading, isError, error, refetch } = useAnalytics();

  const spamRate = data?.totalComplaints ? Math.round((data.spamCount / data.totalComplaints) * 100) : 0;
  const pendingNgos = data ? data.totalNgos - data.verifiedNgos : 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Analytics" title="Platform overview" description="How the network is handling reports, and whether anything behind the scenes is stuck." />

      {isError ? (
        <ErrorState message={error?.message || "We could not load analytics."} onRetry={refetch} />
      ) : (
        <>
          {pendingNgos > 0 && (
            <Link to="/admin/ngos" className="flex min-h-11 items-center gap-3 rounded-lg border border-high/30 bg-high-bg px-4 py-3 text-sm hover:bg-high-bg/70">
              <AlertTriangle size={18} aria-hidden="true" className="text-high" />
              <span className="flex-1">
                <strong>{pendingNgos}</strong> NGO{pendingNgos > 1 ? "s" : ""} waiting for verification
              </span>
              <ArrowRight size={16} aria-hidden="true" className="text-ink-muted" />
            </Link>
          )}

          <StatStrip
            loading={isLoading}
            stats={[
              { label: "Total complaints", value: data?.totalComplaints ?? 0 },
              { label: "Active cases", value: data?.activeCases ?? 0 },
              { label: "Resolved", value: data?.resolvedCases ?? 0 },
              { label: "Marked as spam", value: data?.totalComplaints ? `${spamRate}%` : "—", hint: data?.totalComplaints ? `${data.spamCount} of ${data.totalComplaints}` : undefined },
            ]}
          />

          {data && (
            <section aria-labelledby="network-heading">
              <h2 id="network-heading" className="mb-3 text-xl">
                NGO network
              </h2>
              <KeyValue
                columns={2}
                items={[
                  { label: "Registered NGOs", value: data.totalNgos },
                  { label: "Verified", value: data.verifiedNgos },
                  { label: "Awaiting verification", value: pendingNgos },
                  { label: "Volunteers", value: data.totalVolunteers },
                ]}
              />
            </section>
          )}

          <OperationsPanel
            useMetrics={useAdminOperations}
            extraParams={{ ngoId }}
            title="Response and workload"
            extraFilters={
              <Select aria-label="NGO" value={ngoId} onChange={(e) => setNgoId(e.target.value)} className="sm:w-52">
                <option value="">All NGOs</option>
                {(ngos || []).map((n) => (
                  <option key={n._id} value={n._id}>{n.name}</option>
                ))}
              </Select>
            }
          />

          <SystemHealth />
        </>
      )}
    </div>
  );
}
