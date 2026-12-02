import React, { useState } from "react";
import { FileText, FileUp, Plus } from "lucide-react";
import { Button, DataTable, DetailSkeleton, EmptyState, ErrorState, FieldGroup, InlineAlert, Input, KeyValue, PageHeader, Pagination, SegmentedControl, Sheet, Textarea } from "../../components/ui";
import { useReportsPage, useReport, useSubmitTextReport, useSubmitPdfReport } from "../../hooks/api/useReports";
import { useToast } from "../../context/ToastContext";
import { formatDateTime } from "../../utils/format";

const PAGE_SIZE = 20;
const MAX_TITLE = 200;
const MAX_TEXT = 20000;
const MAX_PDF_BYTES = 5 * 1024 * 1024;

function NewReportForm({ onDone }) {
  const submitText = useSubmitTextReport();
  const submitPdf = useSubmitPdfReport();
  const toast = useToast();
  const [mode, setMode] = useState("text");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");

  const validate = () => {
    const next = {};
    if (!title.trim()) next.title = "Give the report a title.";
    else if (title.length > MAX_TITLE) next.title = `Keep the title under ${MAX_TITLE} characters.`;
    if (mode === "text") {
      if (!text.trim()) next.text = "Paste or type the report text.";
      else if (text.length > MAX_TEXT) next.text = `Keep the text under ${MAX_TEXT} characters (now ${text.length}).`;
    } else if (!file) next.file = "Choose a PDF file.";
    else if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") next.file = "Only PDF files are accepted.";
    else if (file.size > MAX_PDF_BYTES) next.file = "The file is larger than 5 MB.";
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    try {
      if (mode === "text") await submitText.mutateAsync({ title: title.trim(), content: text });
      else await submitPdf.mutateAsync({ title: title.trim(), file });
      toast.success("Report added", "A summary is being prepared.");
      onDone();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const pending = submitText.isPending || submitPdf.isPending;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError && <InlineAlert tone="error" title="Could not add the report">{formError}</InlineAlert>}
      <SegmentedControl label="Report format" value={mode} onChange={(m) => { setMode(m); setErrors({}); }} options={[{ value: "text", label: "Text" }, { value: "pdf", label: "PDF upload", icon: FileUp }]} />
      <FieldGroup label="Title" error={errors.title}>
        <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
      </FieldGroup>
      {mode === "text" ? (
        <FieldGroup label="Report text" error={errors.text} hint={`${text.length} / ${MAX_TEXT} characters`}>
          <Textarea rows={8} required value={text} onChange={(e) => setText(e.target.value)} />
        </FieldGroup>
      ) : (
        <FieldGroup label="PDF file" hint="One PDF, up to 5 MB." error={errors.file}>
          <Input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="py-2" />
        </FieldGroup>
      )}
      <Button type="submit" variant="accent" loading={pending}>
        Add report
      </Button>
    </form>
  );
}

function ReportDetail({ id }) {
  const { data: detail, isLoading, isError, refetch } = useReport(id);
  if (isLoading) return <DetailSkeleton />;
  if (isError) return <ErrorState message="We could not load this report." onRetry={refetch} />;

  return (
    <div className="flex flex-col gap-5">
      <h3 className="text-lg font-display">{detail.title}</h3>
      <KeyValue columns={2} items={[{ label: "Added", value: formatDateTime(detail.createdAt) }, { label: "Format", value: detail.reportType }]} />
      <div>
        <h4 className="eyebrow mb-1.5">Summary</h4>
        {detail.aiExtractedSummary ? (
          <>
            <p className="text-sm text-ink">{detail.aiExtractedSummary}</p>
            <p className="mt-1 text-xs text-ink-muted">Written automatically; check it against the original.</p>
          </>
        ) : (
          <p className="text-sm text-ink-secondary">The summary is still being prepared. Check back shortly.</p>
        )}
      </div>
      {detail.originalText && (
        <div>
          <h4 className="eyebrow mb-1.5">Original text</h4>
          <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-surface-subtle p-3 font-mono text-xs text-ink-secondary">{detail.originalText}</p>
        </div>
      )}
    </div>
  );
}

export default function Reports() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useReportsPage({ page, limit: PAGE_SIZE });
  const [newOpen, setNewOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const columns = [
    { key: "title", header: "Report", cell: (r) => <span className="font-medium">{r.title}</span> },
    { key: "type", header: "Format", priority: 2, cell: (r) => r.reportType },
    { key: "created", header: "Added", cell: (r) => formatDateTime(r.createdAt) },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Situation reports"
        title="Field and situation reports"
        description="Add a report as text or PDF and get a short summary to scan."
        actions={
          <Button variant="accent" onClick={() => setNewOpen(true)}>
            <Plus size={16} aria-hidden="true" /> New report
          </Button>
        }
      />

      {isError ? (
        <ErrorState message={error?.message || "We could not load reports."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="Situation reports"
            columns={columns}
            rows={data?.items || []}
            loading={isLoading}
            getRowKey={(r) => r._id}
            onRowClick={(r) => setSelectedId(r._id)}
            empty={<EmptyState icon={FileText} title="No reports yet" message="Add the first report with the New report button." />}
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="reports" />
        </div>
      )}

      <Sheet isOpen={newOpen} onClose={() => setNewOpen(false)} title="New report">
        <NewReportForm onDone={() => setNewOpen(false)} />
      </Sheet>
      <Sheet isOpen={Boolean(selectedId)} onClose={() => setSelectedId(null)} title="Report">
        {selectedId && <ReportDetail id={selectedId} />}
      </Sheet>
    </div>
  );
}
