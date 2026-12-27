import React, { useState } from "react";
import { Bell } from "lucide-react";
import { DataTable, EmptyState, ErrorState, FieldGroup, FilterBar, Input, PageHeader, Pagination, SegmentedControl, Select } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useAuditLogsPage } from "../../hooks/api/useSuperAdmin";
import { formatDateTime } from "../../utils/format";

const PAGE_SIZE = 30;
const SOURCES = [
  { value: "notifications", label: "Notifications" },
  { value: "agentRuns", label: "Agent runs" },
];
const STATUS_BY_SOURCE = {
  notifications: ["QUEUED", "PROCESSING", "SENT", "FAILED", "CANCELLED"],
  agentRuns: ["SUCCESS", "FAILED"],
};

// LLM traces carry usage and steps. Only IDs, names, counts and outcomes are shown, never text.
const isLlmTrace = (run) => run.kind === "LLM_AGENT";

function TraceSummary({ run }) {
  const steps = run.steps || [];
  const tokens = (run.usage?.inputTokens || 0) + (run.usage?.outputTokens || 0);
  const calls = run.usage?.modelCalls || 0;
  const path = steps
    .slice(0, 8)
    .map((step) => (step.kind === "TOOL" ? `${step.name} ${step.outcome.toLowerCase()}` : `model ${step.outcome.toLowerCase()}`))
    .join(" → ");

  return (
    <div className="text-xs text-ink-secondary">
      <div>{calls} model {calls === 1 ? "call" : "calls"} · {tokens.toLocaleString()} tokens</div>
      {path && <div className="line-clamp-1 font-mono" title={path}>{path}</div>}
    </div>
  );
}

export default function AuditLogs() {
  const [source, setSource] = useState("notifications");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  // `to` is a date; make it inclusive of the whole day.
  const params = { page, limit: PAGE_SIZE, source, status, from: from ? new Date(from).toISOString() : "", to: to ? new Date(`${to}T23:59:59.999`).toISOString() : "" };
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAuditLogsPage(params);

  const rows = (source === "notifications" ? data?.notifications : data?.agentRuns) || [];
  const pagination = data?.pagination?.[source];
  const filtersActive = Boolean(status || from || to);
  const reset = () => { setStatus(""); setFrom(""); setTo(""); setPage(1); };
  const changeSource = (value) => { setSource(value); setStatus(""); setPage(1); };

  const mono = (value) => <span className="font-mono text-xs">{value}</span>;
  const notificationColumns = [
    { key: "time", header: "Time", cell: (n) => <span className="whitespace-nowrap">{formatDateTime(n.createdAt)}</span> },
    { key: "subject", header: "Subject", cell: (n) => <span className="line-clamp-1">{n.subject}</span> },
    { key: "status", header: "Status", cell: (n) => <StatusBadge status={n.status} /> },
    { key: "recipient", header: "Recipient", priority: 2, cell: (n) => n.recipientType },
    { key: "channel", header: "Channel", priority: 2, cell: (n) => mono(n.channel) },
  ];
  const agentColumns = [
    { key: "time", header: "Time", cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
    {
      key: "agent",
      header: "Agent",
      cell: (r) => (isLlmTrace(r) ? (
        <span>
          {r.agentName}
          {r.promptVersion && <span className="ml-2">{mono(r.promptVersion)}</span>}
        </span>
      ) : r.agentType),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "case", header: "Case", priority: 2, cell: (r) => mono(r.complaintId?.complaintId || "—") },
    {
      key: "summary",
      header: "Decision",
      priority: 2,
      cell: (r) => <span className="line-clamp-1 text-ink-secondary">{isLlmTrace(r) && r.stopReason ? `Stopped: ${r.stopReason}` : r.decisionSummary || "—"}</span>,
    },
    { key: "trace", header: "Trace", priority: 2, cell: (r) => (isLlmTrace(r) ? <TraceSummary run={r} /> : <span className="text-ink-muted">—</span>) },
  ];

  return (
    <div>
      <PageHeader eyebrow="Audit logs" title="What the system did" description="Notification delivery and automated agent decisions, newest first." />

      <div className="mb-4 max-w-md">
        <SegmentedControl label="Log source" value={source} onChange={changeSource} options={SOURCES} />
      </div>

      <FilterBar active={filtersActive} onClear={reset}>
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="sm:w-44">
          <option value="">Any status</option>
          {STATUS_BY_SOURCE[source].map((s) => (
            <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>
          ))}
        </Select>
        <FieldGroup label="From" className="sm:flex-row sm:items-center sm:gap-2">
          <Input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        </FieldGroup>
        <FieldGroup label="To" className="sm:flex-row sm:items-center sm:gap-2">
          <Input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        </FieldGroup>
      </FilterBar>

      {isError ? (
        <ErrorState message={error?.message || "We could not load the audit logs."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption={source === "notifications" ? "Notification log" : "Agent run log"}
            columns={source === "notifications" ? notificationColumns : agentColumns}
            rows={rows}
            loading={isLoading}
            getRowKey={(r) => r._id}
            empty={<EmptyState icon={Bell} title="No entries" message={filtersActive ? "Nothing matches these filters." : "Nothing has been logged yet."} />}
          />
          <Pagination pagination={pagination} onPageChange={setPage} label="entries" />
        </div>
      )}
    </div>
  );
}
