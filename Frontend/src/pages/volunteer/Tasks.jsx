import React, { useState } from "react";
import { ClipboardList, MapPin } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, ErrorState, FieldGroup, ListSkeleton, PageHeader, SegmentedControl, Textarea } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useMyAssignments, useUpdateMyAssignmentProgress } from "../../hooks/api/useAssignments";
import { useToast } from "../../context/ToastContext";
import { formatDateTime } from "../../utils/format";

const PROGRESS_OPTIONS = [
  { value: "in_progress", label: "Still working" },
  { value: "completed", label: "Finished" },
];

// Each card owns its draft, so one task's note never leaks into another's.
function TaskCard({ assignment: a }) {
  const [status, setStatus] = useState("in_progress");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [confirmDone, setConfirmDone] = useState(false);
  const update = useUpdateMyAssignmentProgress();
  const toast = useToast();

  const title = a.complaintId?.aiExtractedData?.summary || a.needId?.title || "Relief assignment";
  const finished = ["completed", "cancelled"].includes(a.status);

  const save = async () => {
    try {
      const res = await update.mutateAsync({ assignmentId: a._id, status, notes: notes.trim() });
      if (res.success) {
        toast.success(status === "completed" ? "Task marked finished" : "Progress logged");
        setNotes("");
        setStatus("in_progress");
      }
    } catch (err) {
      toast.error("We could not save that", err.message);
    } finally {
      setConfirmDone(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!notes.trim()) {
      setError("Add a short note about what you did or what you see.");
      return;
    }
    setError("");
    if (status === "completed") setConfirmDone(true);
    else save();
  };

  return (
    <li className="rounded-lg border border-border bg-surface p-5 shadow-e1">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold font-sans">{title}</h2>
        <StatusBadge status={a.status} />
      </div>
      <p className="mt-1 text-xs text-ink-muted">Assigned {formatDateTime(a.createdAt)}</p>

      {a.complaintId?.locationHint && (
        <p className="mt-2 flex items-center gap-1 text-sm text-ink-secondary">
          <MapPin size={14} aria-hidden="true" /> {a.complaintId.locationHint}
        </p>
      )}
      {a.complaintId?.originalText && <p className="mt-2 text-sm text-ink-secondary">{a.complaintId.originalText}</p>}

      {a.progressUpdates?.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <h3 className="eyebrow mb-2">Progress log</h3>
          <ul className="flex flex-col gap-2">
            {a.progressUpdates.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <StatusBadge status={p.status} />
                <span className="flex-1 text-ink-secondary">{p.message}</span>
                <span className="font-mono text-xs text-ink-muted">{formatDateTime(p.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!finished && (
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          <SegmentedControl label="Progress" value={status} onChange={setStatus} options={PROGRESS_OPTIONS} />
          <FieldGroup label="Note" error={error}>
            <Textarea rows={2} maxLength={1000} placeholder="What have you done, or what do you need?" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FieldGroup>
          <Button type="submit" variant="primary" loading={update.isPending}>
            Log progress
          </Button>
        </form>
      )}

      <ConfirmDialog
        isOpen={confirmDone}
        onClose={() => setConfirmDone(false)}
        onConfirm={save}
        title="Mark this task finished?"
        message="Your NGO will see it as completed and you will be free for new offers."
        confirmLabel="Mark finished"
        loading={update.isPending}
      />
    </li>
  );
}

export default function VolunteerTasks() {
  const { data, isLoading, isError, error, refetch } = useMyAssignments();
  const tasks = data || [];

  return (
    <div>
      <PageHeader eyebrow="Tasks" title="Your tasks" description="Log what you are doing so your NGO and the people waiting can follow along." />

      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState message={error?.message || "We could not load your tasks."} onRetry={refetch} />
      ) : tasks.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No active tasks" message="Accepted offers appear here as tasks." />
      ) : (
        <ul className="flex flex-col gap-4">
          {tasks.map((a) => (
            <TaskCard key={a._id} assignment={a} />
          ))}
        </ul>
      )}
    </div>
  );
}
