import React, { useMemo, useState } from "react";
import { Inbox, MapPin, Users } from "lucide-react";
import { Button, ConfirmDialog, DataTable, EmptyState, ErrorState, KeyValue, PageHeader, Sheet } from "../../components/ui";
import { CountdownChip, SeverityBadge } from "../../components/domain";
import { useCaseOffers, useRespondToCaseOffer } from "../../hooks/api/useCaseOffers";
import { useToast } from "../../context/ToastContext";
import { bySeverity, railTone } from "../../utils/severity";
import { categoryLabel } from "../../utils/categories";

export default function CaseOffers() {
  const { data, isLoading, isError, error, refetch } = useCaseOffers("PENDING");
  const respond = useRespondToCaseOffer();
  const toast = useToast();
  const [actioningId, setActioningId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [selected, setSelected] = useState(null);

  // Most severe first, then the offer that expires soonest.
  const offers = useMemo(
    () => [...(data || [])].sort((a, b) => bySeverity(a.complaintId?.severity, b.complaintId?.severity) || new Date(a.expiresAt) - new Date(b.expiresAt)),
    [data],
  );

  const handleRespond = async (offer, decision) => {
    setActioningId(offer._id);
    try {
      const res = await respond.mutateAsync({ offerId: offer._id, decision });
      if (res.success) {
        const caseId = offer.complaintId?.complaintId;
        toast.success(decision === "ACCEPT" ? `Case ${caseId} accepted` : `Case ${caseId} rejected`, decision === "ACCEPT" ? "Volunteer matching starts next." : "It will be offered to another NGO.");
        setSelected(null);
        setRejecting(null);
      }
    } catch (err) {
      toast.error("That did not go through", err.message);
    } finally {
      setActioningId(null);
    }
  };

  const actions = (offer) => (
    <div className="flex gap-2" onClick={(event) => event.stopPropagation()}>
      <Button variant="accent" size="sm" loading={actioningId === offer._id && !rejecting} disabled={Boolean(actioningId)} onClick={() => handleRespond(offer, "ACCEPT")}>
        Accept
      </Button>
      <Button variant="danger" size="sm" disabled={Boolean(actioningId)} onClick={() => setRejecting(offer)}>
        Reject
      </Button>
    </div>
  );

  const columns = [
    {
      key: "case",
      header: "Case",
      cell: (offer) => (
        <div className="min-w-0 max-w-xl">
          <div className="font-mono text-sm font-medium">{offer.complaintId?.complaintId}</div>
          <p className="mt-0.5 line-clamp-2 text-sm text-ink-secondary">{offer.complaintId?.originalText}</p>
        </div>
      ),
    },
    { key: "severity", header: "Severity", cell: (offer) => <SeverityBadge severity={offer.complaintId?.severity} /> },
    { key: "left", header: "Time left", cell: (offer) => <CountdownChip expiresAt={offer.expiresAt} /> },
    { key: "people", header: "Staff", priority: 2, align: "right", cell: (offer) => <span className="tabular">{offer.complaintId?.requiredPeople || 1}</span> },
    { key: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: actions },
  ];

  const current = selected && offers.find((o) => o._id === selected);

  return (
    <div>
      <PageHeader
        eyebrow="Case offers"
        title="Cases waiting for your response"
        description="Ordered by severity, then by how soon the offer expires. Unanswered offers move to the next NGO. This page refreshes every 30 seconds."
      />

      {isError ? (
        <ErrorState message={error?.message || "We could not load case offers."} onRetry={refetch} />
      ) : (
        <DataTable
          caption="Pending case offers"
          columns={columns}
          rows={offers}
          loading={isLoading}
          getRowKey={(offer) => offer._id}
          getRowTone={(offer) => railTone(offer.complaintId?.severity)}
          onRowClick={(offer) => setSelected(offer._id)}
          empty={<EmptyState icon={Inbox} title="No pending offers" message="New cases appear here automatically. This page refreshes every 30 seconds." />}
        />
      )}

      <Sheet isOpen={Boolean(current)} onClose={() => setSelected(null)} title="Case details">
        {current && (
          <div className="flex flex-col gap-5">
            <div>
              <div className="font-mono text-lg">{current.complaintId?.complaintId}</div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <SeverityBadge severity={current.complaintId?.severity} />
                <CountdownChip expiresAt={current.expiresAt} />
              </div>
            </div>
            <div>
              <h3 className="eyebrow mb-1.5">Report</h3>
              <p className="whitespace-pre-wrap text-sm text-ink">{current.complaintId?.originalText}</p>
            </div>
            <KeyValue
              items={[
                { label: "Type of help", value: categoryLabel(current.complaintId?.category) },
                { label: "Location", value: current.complaintId?.locationHint && (<span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden="true" /> {current.complaintId.locationHint}</span>) },
                { label: "Staff needed", value: <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden="true" /> {current.complaintId?.requiredPeople || 1}</span> },
                { label: "Skills needed", value: current.complaintId?.requiredSkills?.join(", ") },
                { label: "Match score", value: current.matchScore },
              ]}
            />
            <div className="flex gap-2 border-t border-border pt-4">{actions(current)}</div>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        onConfirm={() => handleRespond(rejecting, "REJECT")}
        title="Reject this case?"
        message={`Case ${rejecting?.complaintId?.complaintId} will be offered to another NGO. You will not see it again.`}
        confirmLabel="Reject case"
        danger
        loading={Boolean(rejecting) && actioningId === rejecting?._id}
      />
    </div>
  );
}
