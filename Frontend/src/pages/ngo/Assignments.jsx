import React, { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { Button, ConfirmDialog, DataTable, EmptyState, ErrorState, FieldGroup, FilterBar, KeyValue, PageHeader, Pagination, SegmentedControl, Select, Sheet, Textarea } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useAssignmentsPage, useUpdateAssignmentStatus } from "../../hooks/api/useAssignments";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, relativeTime } from "../../utils/format";

const PAGE_SIZE = 20;
const STATUSES = [
  { value: "assigned", label: "Assigned" },
  { value: "travelling", label: "Travelling" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function EditPanel({ assignment, onDone }) {
  const update = useUpdateAssignmentStatus();
  const toast = useToast();
  const [status, setStatus] = useState(assignment.status);
  const [notes, setNotes] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const save = async () => {
    try {
      await update.mutateAsync({ id: assignment._id, status, notes: notes.trim() || undefined });
      toast.success("Task updated", `Now ${STATUSES.find((s) => s.value === status)?.label.toLowerCase()}.`);
      onDone();
    } catch (err) {
      toast.error("We could not update that task", err.message);
    } finally {
      setConfirmCancel(false);
    }
  };

  const submit = () => (status === "cancelled" && assignment.status !== "cancelled" ? setConfirmCancel(true) : save());

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-lg font-display">{assignment.needId?.title || "Relief assignment"}</h3>
        {assignment.needId?.extractedData?.summary && <p className="mt-1 text-sm text-ink-secondary">{assignment.needId.extractedData.summary}</p>}
      </div>
      <KeyValue
        columns={2}
        items={[
          { label: "Volunteer", value: assignment.volunteerId?.name },
          { label: "Contact", value: assignment.volunteerId?.phone || assignment.volunteerId?.email },
          { label: "Created", value: formatDateTime(assignment.createdAt) },
          { label: "Last update", value: formatDateTime(assignment.updatedAt) },
          { label: "Latest note", value: assignment.notes },
        ]}
      />
      <FieldGroup label="Status">
        <SegmentedControl label="Status" value={status} onChange={setStatus} options={STATUSES} />
      </FieldGroup>
      <FieldGroup label="Note (optional)" hint="Visible to your team and the volunteer.">
        <Textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </FieldGroup>
      <Button variant="primary" loading={update.isPending} disabled={status === assignment.status && !notes.trim()} onClick={submit}>
        Save update
      </Button>
      <ConfirmDialog
        isOpen={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={save}
        title="Cancel this task?"
        message="The volunteer will be released from it. This cannot be undone."
        confirmLabel="Cancel task"
        danger
        loading={update.isPending}
      />
    </div>
  );
}

export default function Assignments() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAssignmentsPage({ page, limit: PAGE_SIZE, status });

  const rows = data?.items || [];
  const selected = rows.find((a) => a._id === selectedId);

  const columns = [
    {
      key: "task",
      header: "Task",
      cell: (a) => (
        <div className="max-w-md">
          <div className="font-medium">{a.needId?.title || "Relief assignment"}</div>
          {a.needId?.extractedData?.summary && <p className="line-clamp-1 text-sm text-ink-secondary">{a.needId.extractedData.summary}</p>}
        </div>
      ),
    },
    { key: "volunteer", header: "Volunteer", cell: (a) => a.volunteerId?.name || "—" },
    { key: "status", header: "Status", cell: (a) => <StatusBadge status={a.status} /> },
    { key: "updated", header: "Updated", priority: 2, cell: (a) => <span title={formatDateTime(a.updatedAt)}>{relativeTime(a.updatedAt)}</span> },
  ];

  return (
    <div>
      <PageHeader eyebrow="Task allocations" title="Field work in progress" description="Volunteers assigned to needs. Open a task to update its status or leave a note." />

      <FilterBar active={Boolean(status)} onClear={() => { setStatus(""); setPage(1); }}>
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="sm:w-48">
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </Select>
      </FilterBar>

      {isError ? (
        <ErrorState message={error?.message || "We could not load task allocations."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="Task allocations"
            columns={columns}
            rows={rows}
            loading={isLoading}
            getRowKey={(a) => a._id}
            onRowClick={(a) => setSelectedId(a._id)}
            empty={
              <EmptyState
                icon={ClipboardCheck}
                title={status ? "No tasks with this status" : "No task allocations yet"}
                message={status ? "Try another status." : "When you assign a volunteer to a need, the task shows up here."}
              />
            }
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="tasks" />
        </div>
      )}

      <Sheet isOpen={Boolean(selected)} onClose={() => setSelectedId(null)} title="Task details">
        {selected && <EditPanel key={selected._id} assignment={selected} onDone={() => setSelectedId(null)} />}
      </Sheet>
    </div>
  );
}
