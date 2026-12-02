import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Clock } from "lucide-react";
import { DataTable, ErrorState, PageHeader } from "../../components/ui";
import { CountdownChip, OperationsPanel, SeverityBadge, StatStrip } from "../../components/domain";
import { useOperations, useOverview } from "../../hooks/api/useDashboard";
import { useCaseOffers } from "../../hooks/api/useCaseOffers";
import { bySeverity, railTone } from "../../utils/severity";

const EXPIRING_SOON_MS = 10 * 60 * 1000;

function AttentionItem({ to, icon: Icon, tone, children }) {
  return (
    <li>
      <Link to={to} className="flex min-h-11 items-center gap-3 px-4 py-3 text-sm hover:bg-surface-subtle">
        <Icon size={18} aria-hidden="true" className={tone} />
        <span className="flex-1">{children}</span>
        <ArrowRight size={16} aria-hidden="true" className="text-ink-muted" />
      </Link>
    </li>
  );
}

export default function Overview() {
  const overview = useOverview();
  const offersQuery = useCaseOffers("PENDING");
  const stats = overview.data;
  const offers = offersQuery.data || [];

  const expiringSoon = offers.filter((o) => new Date(o.expiresAt) - Date.now() < EXPIRING_SOON_MS).length;
  const criticalNeeds = stats?.criticalNeeds || 0;
  const hasAttention = expiringSoon > 0 || criticalNeeds > 0;

  const waiting = [...offers]
    .sort((a, b) => bySeverity(a.complaintId?.severity, b.complaintId?.severity) || new Date(a.expiresAt) - new Date(b.expiresAt))
    .slice(0, 5);

  const columns = [
    { key: "id", header: "Case", cell: (o) => <span className="whitespace-nowrap font-mono text-sm">{o.complaintId?.complaintId}</span> },
    { key: "text", header: "Report", cell: (o) => <span className="line-clamp-1 text-ink-secondary">{o.complaintId?.originalText}</span> },
    { key: "severity", header: "Severity", cell: (o) => <SeverityBadge severity={o.complaintId?.severity} /> },
    { key: "left", header: "Time left", align: "right", cell: (o) => <CountdownChip expiresAt={o.expiresAt} /> },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Overview" title="What needs you now" description="Cases waiting for a response, and the state of your team." />

      {overview.isError ? (
        <ErrorState message="We could not load your overview." onRetry={overview.refetch} requestId={overview.error?.requestId} />
      ) : (
        <>
          {hasAttention && (
            <section aria-labelledby="attention-heading">
              <h2 id="attention-heading" className="eyebrow mb-2">
                Needs attention
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-high/30 bg-high-bg">
                {expiringSoon > 0 && (
                  <AttentionItem to="/ngo/case-offers" icon={Clock} tone="text-high">
                    <strong>{expiringSoon}</strong> case offer{expiringSoon > 1 ? "s" : ""} will expire in under 10 minutes
                  </AttentionItem>
                )}
                {criticalNeeds > 0 && (
                  <AttentionItem to="/ngo/needs" icon={AlertTriangle} tone="text-critical">
                    <strong>{criticalNeeds}</strong> critical need{criticalNeeds > 1 ? "s" : ""} still open
                  </AttentionItem>
                )}
              </ul>
            </section>
          )}

          <StatStrip
            loading={overview.isLoading}
            stats={[
              { label: "Open needs", value: stats?.totalNeeds ?? 0 },
              { label: "Active assignments", value: stats?.activeAssignments ?? 0 },
              { label: "Volunteers available", value: stats?.availableVolunteers ?? 0, hint: `of ${stats?.totalVolunteers ?? 0} on your roster` },
              { label: "Completion rate", value: stats?.totalAssignments ? `${stats.completionRate}%` : "—", hint: stats?.totalAssignments ? `${stats.completedAssignments} of ${stats.totalAssignments} assignments` : "No assignments yet" },
            ]}
          />

          <section aria-labelledby="waiting-heading">
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 id="waiting-heading" className="text-xl">
                Waiting for your response
              </h2>
              <Link to="/ngo/case-offers" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-600 hover:underline underline-offset-2">
                All offers <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {offersQuery.isError ? (
              <ErrorState message="We could not load case offers." onRetry={offersQuery.refetch} />
            ) : (
              <DataTable
                caption="Top pending case offers"
                columns={columns}
                rows={waiting}
                loading={offersQuery.isLoading}
                skeletonRows={3}
                getRowKey={(o) => o._id}
                getRowTone={(o) => railTone(o.complaintId?.severity)}
                getRowHref={() => "/ngo/case-offers"}
                empty={<p className="rounded-lg border border-dashed border-border-strong px-6 py-8 text-center text-sm text-ink-secondary">No pending offers. New cases appear here automatically.</p>}
              />
            )}
          </section>

          <OperationsPanel useMetrics={useOperations} title="Response and workload" />
        </>
      )}
    </div>
  );
}
