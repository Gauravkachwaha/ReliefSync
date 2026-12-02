import React, { useMemo, useState } from "react";
import { Compass, Users } from "lucide-react";
import { Badge, Button, DataTable, DetailSkeleton, EmptyState, ErrorState, KeyValue, ListSkeleton, PageHeader, Sheet } from "../../components/ui";
import { SeverityBadge } from "../../components/domain";
import { useNeeds, useRecommendations } from "../../hooks/api/useNeeds";
import { useCreateAssignment } from "../../hooks/api/useAssignments";
import { useToast } from "../../context/ToastContext";
import { bySeverity, railTone } from "../../utils/severity";

const OPEN_STATUS = (need) => !["completed", "resolved"].includes(String(need.status).toLowerCase());

function Recommendations({ need, onAssigned }) {
  const { data, isLoading, isError, refetch } = useRecommendations(need._id);
  const createAssignment = useCreateAssignment();
  const toast = useToast();
  const [assigningId, setAssigningId] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const handleAssign = async (volunteer) => {
    setAssigningId(volunteer._id);
    try {
      const res = await createAssignment.mutateAsync({ needId: need._id, volunteerId: volunteer._id });
      if (res.success) {
        toast.success(`${volunteer.name} assigned`, "A task allocation was created.");
        onAssigned();
      }
    } catch (err) {
      toast.error("We could not assign that volunteer", err.message);
    } finally {
      setAssigningId(null);
    }
  };

  if (isLoading) return <ListSkeleton rows={3} />;
  if (isError) return <ErrorState message="We could not fetch recommendations." onRetry={refetch} />;

  const recs = data?.recommendations || [];
  if (recs.length === 0) {
    return <EmptyState icon={Users} title="No suitable volunteers" message="No available volunteer matches this need right now. Add volunteers or wait for someone to become available." />;
  }

  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
      {recs.map((rec) => {
        const v = rec.volunteer;
        const open = expanded === v._id;
        return (
          <li key={v._id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{v.name}</div>
                <div className="text-sm text-ink-secondary break-all">{v.location}</div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl leading-none tabular">{rec.matchScore}</div>
                <div className="eyebrow mt-1">Match score</div>
              </div>
            </div>
            {v.skills?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {v.skills.map((skill) => (
                  <Badge key={skill} tone="low" label={skill} />
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="accent" size="sm" loading={assigningId === v._id} disabled={Boolean(assigningId)} onClick={() => handleAssign(v)}>
                Assign
              </Button>
              <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setExpanded(open ? null : v._id)}>
                {open ? "Hide" : "Why this score"}
              </Button>
            </div>
            {open && (
              <KeyValue
                className="mt-3 rounded-md bg-surface-subtle p-3"
                columns={2}
                items={[
                  { label: "Matched skills", value: rec.matchedSkillsCount },
                  { label: "Reliability", value: v.reliabilityScore != null ? `${v.reliabilityScore} / 100` : null },
                  { label: "Workload", value: v.maxActiveAssignments ? `${v.currentActiveAssignments || 0} of ${v.maxActiveAssignments} tasks` : null },
                  { label: "Phone", value: v.phone },
                ]}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function NeedsMatching() {
  const { data, isLoading, isError, error, refetch } = useNeeds();
  const [selectedId, setSelectedId] = useState(null);

  const needs = useMemo(() => (data || []).filter(OPEN_STATUS).sort((a, b) => bySeverity(a.priority, b.priority)), [data]);
  const selected = needs.find((need) => need._id === selectedId);

  const columns = [
    {
      key: "title",
      header: "Need",
      cell: (need) => (
        <div className="max-w-xl">
          <div className="font-medium">{need.title}</div>
          <p className="line-clamp-1 text-sm text-ink-secondary">{need.extractedData?.summary}</p>
        </div>
      ),
    },
    { key: "priority", header: "Priority", cell: (need) => <SeverityBadge severity={need.priority} /> },
    {
      key: "skills",
      header: "Skills needed",
      priority: 2,
      cell: (need) => (need.extractedData?.requiredSkills?.length ? need.extractedData.requiredSkills.join(", ") : "—"),
    },
    { key: "action", header: <span className="sr-only">Action</span>, align: "right", cell: () => <span className="text-sm font-semibold text-accent-600">Find volunteers</span> },
  ];

  return (
    <div>
      <PageHeader eyebrow="Needs and matching" title="Needs to staff" description="Pick a need to see recommended volunteers ranked by skills, availability and reliability." />

      {isError ? (
        <ErrorState message={error?.message || "We could not load needs."} onRetry={refetch} />
      ) : (
        <DataTable
          caption="Open needs"
          columns={columns}
          rows={needs}
          loading={isLoading}
          getRowKey={(need) => need._id}
          getRowTone={(need) => railTone(need.priority)}
          onRowClick={(need) => setSelectedId(need._id)}
          empty={<EmptyState icon={Compass} title="Nothing to staff" message="Accepted cases become needs here. You are all caught up." />}
        />
      )}

      <Sheet isOpen={Boolean(selected)} onClose={() => setSelectedId(null)} title="Recommended volunteers">
        {selected && (
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="text-lg font-display">{selected.title}</h3>
              <p className="mt-1 text-sm text-ink-secondary">{selected.extractedData?.summary}</p>
            </div>
            <Recommendations need={selected} onAssigned={() => setSelectedId(null)} />
          </div>
        )}
        {!selected && <DetailSkeleton />}
      </Sheet>
    </div>
  );
}
