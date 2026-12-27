import React, { useMemo, useState } from "react";
import { CheckCircle, Siren } from "lucide-react";
import { Badge, Button, DataTable, EmptyState, ErrorState, FieldGroup, FilterBar, KeyValue, PageHeader, Pagination, Select, Sheet, Tabs, Textarea } from "../../components/ui";
import { SeverityBadge } from "../../components/domain";
import { useCorrectClassification, useEscalationsPage, useResolveEscalation } from "../../hooks/api/useSuperAdmin";
import { useToast } from "../../context/toastState";
import { formatDateTime, relativeTime } from "../../utils/format";
import { humanizeStatus } from "../../utils/severity";

const PAGE_SIZE = 20;
const TABS = [
  { value: "OPEN", label: "Open" },
  { value: "RESOLVED", label: "Resolved" },
];
const REASONS = ["NO_ELIGIBLE_NGO", "NO_ELIGIBLE_VOLUNTEER"];

const CATEGORY_OPTIONS = ["MEDICAL_SUPPORT", "FOOD_RELIEF", "SHELTER_SUPPORT", "DISASTER_RELIEF", "WOMEN_CHILD_SAFETY", "CIVIC_GRIEVANCE", "GENERAL_SUPPORT"];
const SEVERITY_OPTIONS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

// A reviewer can correct the AI's category and severity. Lowering severity needs a
// written reason, which is stored. The server enforces the same rule.
function ClassificationCorrection({ complaint }) {
  const correct = useCorrectClassification();
  const toast = useToast();
  const currentCategory = complaint.category || "";
  const currentSeverity = complaint.severity || "";
  const [category, setCategory] = useState(currentCategory);
  const [severity, setSeverity] = useState(currentSeverity);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const categoryChanged = category !== currentCategory;
  const severityChanged = severity !== currentSeverity;
  const lowering = severityChanged && Boolean(currentSeverity) && SEVERITY_RANK[severity] < SEVERITY_RANK[currentSeverity];
  const canSave = (categoryChanged || severityChanged) && category !== "" && severity !== "";

  const submit = async (event) => {
    event.preventDefault();
    if (!canSave) return;

    if (lowering && !reason.trim()) {
      setError("Lowering severity needs a written reason.");
      return;
    }
    setError("");

    const body = { complaintId: complaint._id };
    if (categoryChanged) body.category = category;
    if (severityChanged) body.severity = severity;
    if (lowering) body.reason = reason.trim();

    try {
      const res = await correct.mutateAsync(body);
      if (res.success) toast.success("Classification updated");
    } catch (err) {
      // 409: the classification changed while this was open.
      toast.error("That did not go through", err.message);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-md border border-border p-4">
      <h3 className="eyebrow">Correct the classification</h3>
      <p className="text-xs text-ink-muted">The AI&apos;s suggestion stays on record. Changing it does not re-route the complaint.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldGroup label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Choose a category</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>{humanizeStatus(c)}</option>
            ))}
          </Select>
        </FieldGroup>
        <FieldGroup label="Severity">
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">Choose a severity</option>
            {SEVERITY_OPTIONS.map((s) => (
              <option key={s} value={s}>{humanizeStatus(s)}</option>
            ))}
          </Select>
        </FieldGroup>
      </div>
      {lowering && (
        <FieldGroup label="Why is the severity going down?" hint="Stored with the correction." error={error}>
          <Textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FieldGroup>
      )}
      <div>
        <Button type="submit" variant="accent" loading={correct.isPending} disabled={!canSave}>Save correction</Button>
      </div>
    </form>
  );
}

function ResolvePanel({ escalation, onDone }) {
  const resolve = useResolveEscalation();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (!note.trim()) {
      setError("Describe how this was handled.");
      return;
    }
    try {
      const res = await resolve.mutateAsync({ escalationId: escalation._id, resolvedNote: note.trim() });
      if (res.success) {
        toast.success("Escalation resolved");
        onDone();
      }
    } catch (err) {
      // 409: someone else resolved it first.
      toast.error("That did not go through", err.message);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={escalation.priority === "URGENT" ? "CRITICAL" : "HIGH"} />
        <Badge tone="low" label={humanizeStatus(escalation.reason)} />
      </div>
      <p className="text-sm">{escalation.message}</p>
      <KeyValue
        columns={2}
        items={[
          { label: "Case", value: escalation.complaintId?.complaintId, mono: true },
          { label: "Location", value: escalation.complaintId?.locationHint },
          { label: "Raised", value: formatDateTime(escalation.createdAt) },
        ]}
      />
      {escalation.complaintId?.originalText && <p className="rounded-md border border-border bg-surface-subtle p-3 text-sm text-ink-secondary">{escalation.complaintId.originalText}</p>}

      {escalation.complaintId?._id && <ClassificationCorrection complaint={escalation.complaintId} />}

      {escalation.status === "RESOLVED" ? (
        <KeyValue items={[{ label: "Resolution", value: escalation.resolvedNote }, { label: "Resolved", value: formatDateTime(escalation.resolvedAt) }]} />
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border pt-4">
          <FieldGroup label="What was done?" hint="Recorded in the audit trail." error={error}>
            <Textarea rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </FieldGroup>
          <Button type="submit" variant="accent" loading={resolve.isPending}>Resolve escalation</Button>
        </form>
      )}
    </div>
  );
}

export default function Escalations() {
  const [status, setStatus] = useState("OPEN");
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useEscalationsPage(status, { page, limit: PAGE_SIZE });
  const [selectedId, setSelectedId] = useState(null);

  // The API pages by status; the reason filter narrows the page being shown.
  const rows = useMemo(() => (data?.items || []).filter((e) => !reason || e.reason === reason), [data, reason]);
  const selected = (data?.items || []).find((e) => e._id === selectedId);

  const columns = [
    {
      key: "case",
      header: "Case",
      cell: (e) => (
        <div className="max-w-xl">
          <div className="font-mono text-sm">{e.complaintId?.complaintId || "—"}</div>
          <p className="line-clamp-1 text-sm text-ink-secondary">{e.message}</p>
        </div>
      ),
    },
    { key: "reason", header: "Reason", cell: (e) => <Badge tone="low" label={humanizeStatus(e.reason)} /> },
    { key: "priority", header: "Priority", priority: 2, cell: (e) => <SeverityBadge severity={e.priority === "URGENT" ? "CRITICAL" : "HIGH"} /> },
    { key: "raised", header: "Raised", cell: (e) => <span title={formatDateTime(e.createdAt)}>{relativeTime(e.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader eyebrow="Escalations" title="Cases automation could not place" description="No eligible NGO or volunteer was found. Someone needs to step in. This page refreshes every 30 seconds." />

      <div className="mb-4">
        <Tabs label="Escalation status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={TABS} />
      </div>

      <FilterBar active={Boolean(reason)} onClear={() => setReason("")}>
        <Select aria-label="Filter by reason" value={reason} onChange={(e) => setReason(e.target.value)} className="sm:w-64">
          <option value="">All reasons</option>
          {REASONS.map((r) => (
            <option key={r} value={r}>{humanizeStatus(r)}</option>
          ))}
        </Select>
      </FilterBar>

      {isError ? (
        <ErrorState message={error?.message || "We could not load escalations."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="Escalations"
            columns={columns}
            rows={rows}
            loading={isLoading}
            getRowKey={(e) => e._id}
            getRowTone={(e) => (e.priority === "URGENT" ? "critical" : "high")}
            onRowClick={(e) => setSelectedId(e._id)}
            empty={<EmptyState icon={status === "OPEN" ? Siren : CheckCircle} title={status === "OPEN" ? "No open escalations" : "No resolved escalations"} message={reason ? "None match this reason." : undefined} />}
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="escalations" />
        </div>
      )}

      <Sheet isOpen={Boolean(selected)} onClose={() => setSelectedId(null)} title="Escalation">
        {selected && <ResolvePanel key={selected._id} escalation={selected} onDone={() => setSelectedId(null)} />}
      </Sheet>
    </div>
  );
}
