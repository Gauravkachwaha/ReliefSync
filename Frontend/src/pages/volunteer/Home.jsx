import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Circle, MapPin, MinusCircle } from "lucide-react";
import { DetailSkeleton, ErrorState, KeyValue, PageHeader, SegmentedControl, StatCard } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useMyProfile, useUpdateMyAvailability, useUpdateMyNotificationPreferences } from "../../hooks/api/useVolunteers";
import { useMyVolunteerOffers } from "../../hooks/api/useVolunteerOffers";
import { useMyAssignments } from "../../hooks/api/useAssignments";
import { useToast } from "../../context/toastState";

const AVAILABILITY_OPTIONS = [
  { value: "available", label: "Available", icon: CheckCircle2 },
  { value: "busy", label: "Busy", icon: MinusCircle },
  { value: "offline", label: "Off duty", icon: Circle },
];

export default function VolunteerHome() {
  const { data: profile, isLoading, isError, refetch } = useMyProfile();
  const { data: offers } = useMyVolunteerOffers("PENDING");
  const { data: assignments } = useMyAssignments();
  const updateAvailability = useUpdateMyAvailability();
  const updatePreferences = useUpdateMyNotificationPreferences();
  const toast = useToast();
  // Optimistic: show the choice at once, roll back (with a toast) if the server refuses.
  const [optimistic, setOptimistic] = useState(null);

  const handleToggle = async (status) => {
    setOptimistic(status);
    try {
      await updateAvailability.mutateAsync(status);
      toast.success("Availability updated", `You are now ${AVAILABILITY_OPTIONS.find((o) => o.value === status)?.label.toLowerCase()}.`);
    } catch (err) {
      toast.error("We could not change your availability", err.message);
    } finally {
      setOptimistic(null);
    }
  };

  if (isLoading) {
    return (
      <div>
        <PageHeader eyebrow="Home" title="Welcome" />
        <DetailSkeleton rows={4} />
      </div>
    );
  }
  if (isError || !profile) {
    return <ErrorState title="Your login is not linked to a volunteer profile" message="Ask your NGO admin to link it, then try again." onRetry={refetch} />;
  }

  const active = (assignments || []).filter((a) => !["completed", "cancelled"].includes(a.status));
  const next = active[0];
  const pendingOffers = offers?.length ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Home" title={`Welcome back, ${profile.name?.split(" ")[0]}`} description="Your availability decides whether new cases are offered to you." />

      <section aria-labelledby="availability-heading" className="rounded-lg border border-border bg-surface p-5">
        <h2 id="availability-heading" className="mb-3 text-base font-semibold font-sans">
          Your availability
        </h2>
        <SegmentedControl label="Availability" value={optimistic || profile.availability} onChange={handleToggle} options={AVAILABILITY_OPTIONS} />
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Link to="/volunteer/offers" className="block rounded-lg focus-visible:outline-offset-2">
          <StatCard label="Offers waiting" value={pendingOffers} tone={pendingOffers > 0 ? "high" : "default"} hint={pendingOffers > 0 ? "Tap to respond" : "Nothing needs you"} />
        </Link>
        <Link to="/volunteer/tasks" className="block rounded-lg focus-visible:outline-offset-2">
          <StatCard label="Active tasks" value={active.length} hint="Tap to log progress" />
        </Link>
      </div>

      {next && (
        <section aria-labelledby="next-heading">
          <h2 id="next-heading" className="mb-3 text-xl">
            Your next task
          </h2>
          <Link to="/volunteer/tasks" className="block rounded-lg border border-border bg-surface p-5 hover:border-border-strong">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{next.complaintId?.aiExtractedData?.summary || next.needId?.title || "Relief assignment"}</div>
                {next.complaintId?.locationHint && (
                  <div className="mt-1 flex items-center gap-1 text-sm text-ink-secondary">
                    <MapPin size={14} aria-hidden="true" /> {next.complaintId.locationHint}
                  </div>
                )}
              </div>
              <StatusBadge status={next.status} />
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent-600">
              Open task <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>
        </section>
      )}

      <section aria-labelledby="alerts-heading" className="rounded-lg border border-border bg-surface p-5">
        <h2 id="alerts-heading" className="mb-2 text-base font-semibold font-sans">
          Text message alerts
        </h2>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-accent-600"
            checked={Boolean(profile.notificationPreferences?.sms)}
            disabled={updatePreferences.isPending || !profile.phone}
            onChange={async (event) => {
              const sms = event.target.checked;
              try {
                await updatePreferences.mutateAsync(sms);
                toast.success(sms ? "Text alerts turned on" : "Text alerts turned off");
              } catch (err) {
                toast.error("We could not change your alerts", err.message);
              }
            }}
          />
          <span className="text-sm">
            <span className="block font-medium text-ink">Send me an SMS when a new case is offered to me</span>
            <span className="block text-ink-secondary">
              {profile.phone ? `To ${profile.phone}. You can turn this off at any time.` : "Ask your NGO admin to add your phone number first."}
            </span>
          </span>
        </label>
      </section>

      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="mb-3 text-xl">
          Your profile
        </h2>
        <KeyValue
          columns={2}
          items={[
            { label: "Reliability", value: profile.reliabilityScore != null ? `${profile.reliabilityScore} / 100` : null },
            { label: "Location", value: profile.location },
            { label: "Skills", value: profile.skills?.length ? profile.skills.join(", ") : null },
          ]}
        />
      </section>
    </div>
  );
}
