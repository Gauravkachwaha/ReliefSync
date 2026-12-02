import React, { useMemo, useState } from "react";
import { Inbox, MapPin } from "lucide-react";
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader } from "../../components/ui";
import { CountdownChip, SeverityBadge } from "../../components/domain";
import { useMyVolunteerOffers, useRespondToVolunteerOffer } from "../../hooks/api/useVolunteerOffers";
import { useToast } from "../../context/ToastContext";
import { bySeverity } from "../../utils/severity";
import { categoryLabel } from "../../utils/categories";

export default function VolunteerOffers() {
  const { data, isLoading, isError, error, refetch } = useMyVolunteerOffers("PENDING");
  const respond = useRespondToVolunteerOffer();
  const toast = useToast();
  const [actioning, setActioning] = useState(null);

  const offers = useMemo(
    () => [...(data || [])].sort((a, b) => bySeverity(a.complaintId?.severity, b.complaintId?.severity) || new Date(a.expiresAt) - new Date(b.expiresAt)),
    [data],
  );

  const handleRespond = async (offer, decision) => {
    setActioning({ id: offer._id, decision });
    try {
      const res = await respond.mutateAsync({ offerId: offer._id, decision });
      if (res.success) toast.success(decision === "ACCEPT" ? "Task accepted" : "Offer declined", decision === "ACCEPT" ? "Find it under Tasks." : undefined);
    } catch (err) {
      toast.error("That did not go through", err.message);
    } finally {
      setActioning(null);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Case offers" title="Offers for you" description="Accept what you can do. Offers expire, and declining is always fine." />

      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState message={error?.message || "We could not load your offers."} onRetry={refetch} />
      ) : offers.length === 0 ? (
        <EmptyState icon={Inbox} title="No offers right now" message="New offers appear here when a case matches your skills and availability. This page refreshes every 30 seconds." />
      ) : (
        <ul className="flex flex-col gap-4">
          {offers.map((offer) => {
            const busy = actioning?.id === offer._id;
            return (
              <li key={offer._id} className="rounded-lg border border-border bg-surface p-5 shadow-e1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <SeverityBadge severity={offer.complaintId?.severity} />
                  <CountdownChip expiresAt={offer.expiresAt} />
                  <span className="ml-auto text-sm text-ink-secondary tabular">{offer.matchScore}% match</span>
                </div>
                <div className="mt-3 font-mono text-sm">{offer.complaintId?.complaintId}</div>
                <p className="mt-1 text-ink">{offer.complaintId?.originalText || "No description available."}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-secondary">
                  {offer.complaintId?.category && <span>{categoryLabel(offer.complaintId.category)}</span>}
                  {offer.complaintId?.locationHint && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={14} aria-hidden="true" /> {offer.complaintId.locationHint}
                    </span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button variant="secondary" disabled={Boolean(actioning)} loading={busy && actioning.decision === "REJECT"} onClick={() => handleRespond(offer, "REJECT")}>
                    Decline
                  </Button>
                  <Button variant="accent" disabled={Boolean(actioning)} loading={busy && actioning.decision === "ACCEPT"} onClick={() => handleRespond(offer, "ACCEPT")}>
                    Accept
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
