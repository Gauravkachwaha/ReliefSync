import React, { useState } from "react";
import { CheckCircle } from "lucide-react";
import { Badge, Button, ConfirmDialog, DataTable, EmptyState, ErrorState, InlineAlert, KeyValue, PageHeader, Pagination, Sheet } from "../../components/ui";
import { useSpamQueuePage, useResolveSpam } from "../../hooks/api/useSuperAdmin";
import { useToast } from "../../context/ToastContext";
import { formatDateTime } from "../../utils/format";

const PAGE_SIZE = 20;
const percent = (value) => `${Math.round((value || 0) * 100)}%`;

export default function SpamQueue() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useSpamQueuePage({ page, limit: PAGE_SIZE });
  const resolve = useResolveSpam();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [confirmBlock, setConfirmBlock] = useState(null);
  const [acting, setActing] = useState(false);

  const rows = data?.items || [];
  const selected = rows.find((c) => c._id === selectedId);

  const decide = async (complaint, decision) => {
    setActing(true);
    try {
      const res = await resolve.mutateAsync({ complaintId: complaint._id, decision });
      if (res.success) {
        toast.success(decision === "ALLOW" ? `${complaint.complaintId} allowed` : `${complaint.complaintId} blocked`, decision === "ALLOW" ? "It will be triaged and routed." : "It will not be routed.");
        setSelectedId(null);
      }
    } catch (err) {
      // A 409 means another reviewer already decided.
      toast.error("That did not go through", err.message);
    } finally {
      setActing(false);
      setConfirmBlock(null);
    }
  };

  const columns = [
    {
      key: "case",
      header: "Report",
      cell: (c) => (
        <div className="max-w-xl">
          <div className="font-mono text-sm">{c.complaintId}</div>
          <p className="line-clamp-2 text-sm text-ink-secondary">{c.originalText}</p>
        </div>
      ),
    },
    { key: "ml", header: "Model score", align: "right", cell: (c) => <span className="tabular">{percent(c.spamScore)}</span> },
    { key: "rules", header: "Rule flags", priority: 2, cell: (c) => (c.spamRuleFlags?.length ? <div className="flex flex-wrap gap-1">{c.spamRuleFlags.map((f) => <Badge key={f} tone="high" label={f} />)}</div> : "None") },
    { key: "when", header: "Submitted", priority: 2, cell: (c) => formatDateTime(c.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Spam review"
        title="Reports held for review"
        description="Flagged by the rule checks or the spam model. A model score alone never blocks a report: a person decides here."
      />

      {isError ? (
        <ErrorState message={error?.message || "We could not load the review queue."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="Reports held for spam review"
            columns={columns}
            rows={rows}
            loading={isLoading}
            getRowKey={(c) => c._id}
            getRowTone={() => "high"}
            onRowClick={(c) => setSelectedId(c._id)}
            empty={<EmptyState icon={CheckCircle} title="Nothing to review" message="Flagged reports appear here. This page refreshes every 30 seconds." />}
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="reports" />
        </div>
      )}

      <Sheet isOpen={Boolean(selected)} onClose={() => setSelectedId(null)} title="Review report">
        {selected && (
          <div className="flex flex-col gap-5">
            <div className="font-mono text-lg">{selected.complaintId}</div>
            <p className="whitespace-pre-wrap text-sm">{selected.originalText}</p>
            <KeyValue
              columns={2}
              items={[
                { label: "Location", value: selected.locationHint },
                { label: "Submitted", value: formatDateTime(selected.createdAt) },
                { label: "Model spam score", value: percent(selected.spamScore) },
                { label: "Rule flags", value: selected.spamRuleFlags?.length ? selected.spamRuleFlags.join(", ") : "None" },
              ]}
            />
            <InlineAlert tone="info" title="How to decide">
              Allow anything that could be a real request for help, even if it is badly written. Block only clear spam. Allowing sends it on to triage and routing.
            </InlineAlert>
            <div className="flex gap-2 border-t border-border pt-4">
              <Button variant="accent" loading={acting && !confirmBlock} disabled={acting} onClick={() => decide(selected, "ALLOW")}>
                Allow and route
              </Button>
              <Button variant="danger" disabled={acting} onClick={() => setConfirmBlock(selected)}>
                Block as spam
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        isOpen={Boolean(confirmBlock)}
        onClose={() => setConfirmBlock(null)}
        onConfirm={() => decide(confirmBlock, "BLOCK")}
        title="Block this report as spam?"
        message={`${confirmBlock?.complaintId} will not be routed to any NGO. Only block it if you are sure no one needs help.`}
        confirmLabel="Block as spam"
        danger
        loading={acting}
      />
    </div>
  );
}
