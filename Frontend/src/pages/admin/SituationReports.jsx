import React, { useState } from "react";
import { FileText } from "lucide-react";
import { Button, DetailSkeleton, EmptyState, ErrorState, InlineAlert, ListSkeleton, PageHeader } from "../../components/ui";
import { useGenerateSituationReport, useSituationReport, useSituationReports } from "../../hooks/api/useSituationReports";

const formatDay = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

// "stuck.status.needs_clarification" reads as "stuck · status · needs clarification".
const metricLabel = (key) => {
  const text = key.split(".").map((part) => part.replace(/_/g, " ")).join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// The figure comes from the stored metrics only. A key with no stored value says so.
function formatMetric(key, value) {
  if (value === null || value === undefined) return "No data";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (key.endsWith("_rate")) return `${(value * 100).toFixed(1)}%`;
    return value.toLocaleString("en-IN", { maximumFractionDigits: 3 });
  }
  return String(value);
}

function ReportDetail({ report }) {
  const { narrative } = report;

  return (
    <article aria-labelledby="sitrep-headline" className="flex flex-col gap-6">
      <header>
        <p className="eyebrow mb-1">Report for {formatDay(report.windowStart)} (UTC)</p>
        <h2 id="sitrep-headline" className="font-display text-2xl text-ink">
          {narrative.headline}
        </h2>
        <p className="mt-1 text-xs text-ink-muted">Generated {formatDateTime(report.generatedAt)} UTC</p>
      </header>

      {narrative.sections.map((section) => (
        <section key={section.title} className="rounded-lg border border-border bg-surface p-5">
          <h3 className="text-base font-semibold text-ink">{section.title}</h3>
          <p className="mt-2 text-sm text-ink-secondary">{section.body}</p>
          {section.metricKeys.length > 0 && (
            <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {section.metricKeys.map((key, index) => (
                <div key={`${key}-${index}`} className="rounded-md bg-surface-subtle p-3">
                  <dt className="text-xs text-ink-muted">{metricLabel(key)}</dt>
                  <dd className="tabular text-lg font-semibold text-ink">{formatMetric(key, report.metrics?.[key])}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}

      {narrative.focus.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2">Focus for tomorrow</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-secondary">
            {narrative.focus.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function SituationReports() {
  const list = useSituationReports(1);
  const [selectedId, setSelectedId] = useState(null);
  const generate = useGenerateSituationReport();
  const [notice, setNotice] = useState(null);

  const items = list.data?.items || [];
  // The newest report is shown until the coordinator picks another.
  const activeId = selectedId ?? items[0]?._id ?? null;
  const detail = useSituationReport(activeId);

  const handleGenerate = async () => {
    setNotice(null);
    try {
      const res = await generate.mutateAsync();
      setNotice(
        res.status === "EXISTS"
          ? { tone: "info", title: "Already written", body: "The report for the last complete UTC day is in the list." }
          : { tone: "info", title: "Report queued", body: "It will appear in the list shortly." },
      );
    } catch (err) {
      setNotice(
        err?.status === 503
          ? { tone: "error", title: "Report unavailable", body: "The report agent is off, or the job could not be queued." }
          : { tone: "error", title: "Could not start the report", body: "Try again in a moment." },
      );
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Situation reports"
        title="Daily situation report"
        description="Written once per UTC day. Every figure comes from the database; the text refers to figures by name."
        actions={
          <Button variant="primary" loading={generate.isPending} onClick={handleGenerate}>
            <FileText size={16} aria-hidden="true" /> Generate now
          </Button>
        }
      />

      {notice && <InlineAlert tone={notice.tone} title={notice.title}>{notice.body}</InlineAlert>}

      {list.isError ? (
        <ErrorState title="Situation reports are unavailable" message={list.error?.message} onRetry={list.refetch} />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[16rem_1fr]">
          <aside aria-label="Reports">
            {list.isLoading ? (
              <ListSkeleton rows={4} />
            ) : items.length === 0 ? (
              <EmptyState title="No reports yet" message="A report is written each day. Use Generate now to write the last complete day." />
            ) : (
              <ul className="flex flex-col gap-2">
                {items.map((report) => (
                  <li key={report._id}>
                    <button
                      type="button"
                      aria-pressed={activeId === report._id}
                      onClick={() => setSelectedId(report._id)}
                      className={`w-full rounded-lg border p-3 text-left ${
                        activeId === report._id ? "border-ink bg-surface" : "border-border bg-surface-subtle hover:bg-surface"
                      }`}
                    >
                      <span className="block text-xs text-ink-muted">{formatDay(report.windowStart)} (UTC)</span>
                      <span className="block text-sm font-medium text-ink">{report.narrative?.headline}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section aria-label="Selected report" className="min-w-0">
            {!activeId ? null : detail.isLoading ? (
              <DetailSkeleton />
            ) : detail.isError ? (
              <ErrorState title="This report could not be loaded" message={detail.error?.message} onRetry={detail.refetch} />
            ) : detail.data ? (
              <ReportDetail report={detail.data} />
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
