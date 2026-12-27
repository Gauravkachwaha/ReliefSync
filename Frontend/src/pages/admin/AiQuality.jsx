import React, { useState } from "react";
import { AlertTriangle, BarChart3, Clock } from "lucide-react";
import { BarChart, DataTable, EmptyState, ErrorState, InlineAlert, KeyValue, PageHeader, SegmentedControl, Sparkline } from "../../components/ui";
import { StatStrip } from "../../components/domain";
import { useAiMetrics, useModelHealth } from "../../hooks/api/useAiMetrics";

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const count = (value) => (Number.isFinite(value) ? value.toLocaleString("en-IN") : "—");
const percent = (rate) => (Number.isFinite(rate) ? `${(rate * 100).toFixed(1)}%` : "—");
const usd = (value, digits = 4) => (Number.isFinite(value) ? `$${value.toFixed(digits)}` : "—");
const millis = (value) => (Number.isFinite(value) ? `${Math.round(value)} ms` : "—");

const versionLabel = (version) => version || "Rule-based or local model";

// A figure is judged only when its window had enough samples. Above the limit it is
// marked with an icon and a screen-reader note, so colour is not the only signal.
function Judged({ value, limit, format, judgeable }) {
  if (!judgeable) return <span className="text-ink-muted">too few samples</span>;
  if (!Number.isFinite(value)) return <span className="text-ink-muted">—</span>;

  const above = Number.isFinite(limit) && value > limit;

  return (
    <span className={`tabular ${above ? "font-semibold text-critical" : ""}`}>
      {format(value)}
      {above && (
        <>
          <AlertTriangle size={12} aria-hidden="true" className="ml-1 inline" />
          <span className="sr-only"> above limit</span>
        </>
      )}
    </span>
  );
}

const driftColumns = (thresholds = {}, minSamples = 0) => [
  { key: "day", header: "Day (UTC)", cell: (s) => <span className="font-medium tabular">{s.windowKey}</span> },
  {
    key: "samples",
    header: "Scored",
    align: "right",
    cell: (s) => <span className="tabular">{count(s.sampleCount)}{s.sampleCapped ? " (capped)" : ""}</span>,
  },
  {
    key: "fallback",
    header: "Fallback rate",
    align: "right",
    cell: (s) => (
      <Judged value={s.fallbackRate} limit={thresholds.fallbackRate} format={percent} judgeable={s.aiCalls >= minSamples} />
    ),
  },
  {
    key: "disagree",
    header: "Rule vs model",
    align: "right",
    priority: 2,
    cell: (s) => (
      <Judged
        value={s.ruleMlCategoryDisagreementRate}
        limit={thresholds.disagreementRate}
        format={percent}
        judgeable={s.sampleCount >= minSamples}
      />
    ),
  },
  {
    key: "corrections",
    header: "Corrections",
    align: "right",
    priority: 2,
    cell: (s) => (
      <Judged value={s.correctionRate} limit={thresholds.correctionRate} format={percent} judgeable={s.sampleCount >= minSamples} />
    ),
  },
  {
    key: "psi",
    header: "Category shift (PSI)",
    align: "right",
    cell: (s) => (
      <Judged
        value={s.psiCategory}
        limit={thresholds.psi}
        format={(v) => v.toFixed(3)}
        judgeable={s.sampleCount >= minSamples}
      />
    ),
  },
];

function DriftPanel() {
  const { data, isLoading, isError, error, refetch } = useModelHealth();
  const snapshots = data?.snapshots ?? [];

  return (
    <section aria-labelledby="drift-heading" className="flex flex-col gap-3">
      <h2 id="drift-heading" className="text-xl">
        Model drift, by day
      </h2>
      <p className="text-sm text-ink-muted">
        Each UTC day is checked against the day before. Figures above their limit are marked. Days with fewer than {data?.minSamples ?? "—"} samples are not judged.
      </p>

      {isError ? (
        <ErrorState title="Drift figures are unavailable" message={error?.message} onRetry={refetch} />
      ) : !isLoading && snapshots.length === 0 ? (
        <EmptyState title="No drift checks yet" message="The first check runs once a full UTC day has passed." />
      ) : (
        <DataTable
          caption="Model drift by day"
          columns={driftColumns(data?.thresholds, data?.minSamples)}
          rows={snapshots}
          loading={isLoading}
          getRowKey={(s) => s.windowKey}
        />
      )}
    </section>
  );
}

function Latency({ latency }) {
  if (!latency || latency.samples === 0) {
    return <p className="text-sm text-ink-muted">No latency samples in this range.</p>;
  }

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <KeyValue
        columns={2}
        items={[
          { label: "Typical (p50)", value: millis(latency.p50Ms) },
          { label: "Slow (p95)", value: millis(latency.p95Ms) },
        ]}
      />
      <BarChart
        label="Latency in milliseconds, p50 and p95"
        items={[
          { label: "p50", value: Math.round(latency.p50Ms ?? 0) },
          { label: "p95", value: Math.round(latency.p95Ms ?? 0), tone: "high" },
        ]}
      />
    </div>
  );
}

const dayColumns = [
  { key: "date", header: "Day (UTC)", cell: (d) => <span className="font-medium tabular">{d.date}</span> },
  { key: "calls", header: "Calls", align: "right", cell: (d) => <span className="tabular">{count(d.calls)}</span> },
  { key: "in", header: "Tokens in", align: "right", priority: 2, cell: (d) => <span className="tabular">{count(d.inputTokens)}</span> },
  { key: "out", header: "Tokens out", align: "right", priority: 2, cell: (d) => <span className="tabular">{count(d.outputTokens)}</span> },
  { key: "cost", header: "Cost", align: "right", cell: (d) => <span className="tabular">{usd(d.costUsd)}</span> },
];

const versionColumns = [
  { key: "version", header: "Prompt version", cell: (v) => <span className="font-medium">{versionLabel(v.promptVersion)}</span> },
  { key: "calls", header: "Calls", align: "right", cell: (v) => <span className="tabular">{count(v.calls)}</span> },
  { key: "in", header: "Tokens in", align: "right", cell: (v) => <span className="tabular">{count(v.inputTokens)}</span> },
  { key: "out", header: "Tokens out", align: "right", cell: (v) => <span className="tabular">{count(v.outputTokens)}</span> },
];

export default function AiQuality() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isError, error, refetch } = useAiMetrics(days);

  const totals = data?.totals;
  const hasCalls = Boolean(totals) && totals.calls > 0;
  const costDays = data?.costPerDay || [];
  const hasCost = costDays.some((day) => day.costUsd !== null);
  const unknownCost = hasCalls && totals.costedCalls < totals.calls;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="AI quality"
        title="AI usage and reliability"
        description="Calls to the AI service, their cost and latency, and how often the rule-based fallback had to answer instead."
      />

      <SegmentedControl label="Date range" value={days} onChange={setDays} options={RANGE_OPTIONS} />

      {isError ? (
        <ErrorState title="AI metrics are unavailable" message={error?.message} onRetry={refetch} />
      ) : (
        <>
          <StatStrip
            loading={isLoading}
            stats={[
              { label: "AI calls", value: count(totals?.calls ?? 0), hint: `Last ${days} days` },
              {
                label: "Fallback rate",
                value: percent(totals?.fallbackRate),
                hint: totals ? `${count(totals.fallbacks)} answered by rules` : undefined,
              },
              {
                label: "Tokens",
                value: count((totals?.inputTokens ?? 0) + (totals?.outputTokens ?? 0)),
                hint: totals ? `${count(totals.inputTokens)} in · ${count(totals.outputTokens)} out` : undefined,
              },
              {
                label: "Cost",
                value: usd(totals?.costUsd),
                hint: unknownCost ? "Some calls have no price" : undefined,
              },
            ]}
          />

          {data && !hasCalls && (
            <EmptyState icon={BarChart3} title="No AI calls in this range" message="Calls appear here once complaints are processed." />
          )}

          {unknownCost && (
            <InlineAlert tone="info" title="Cost is partly unknown">
              Cost shows as a dash until the AI service has its token prices set. Calls made before that are not priced.
            </InlineAlert>
          )}

          {hasCalls && (
            <>
              <section aria-labelledby="latency-heading" className="flex flex-col gap-3">
                <h2 id="latency-heading" className="flex items-center gap-2 text-xl">
                  <Clock size={18} aria-hidden="true" /> Latency
                </h2>
                <Latency latency={data.latency} />
              </section>

              <section aria-labelledby="cost-heading" className="flex flex-col gap-3">
                <h2 id="cost-heading" className="text-xl">
                  Cost per day
                </h2>
                {hasCost && (
                  <Sparkline
                    points={costDays.map((d) => ({ label: d.date, value: d.costUsd ?? 0 }))}
                    summary={`Cost per day in USD: ${costDays.map((d) => `${d.date} ${usd(d.costUsd)}`).join(", ")}`}
                  />
                )}
                <DataTable caption="Cost per day" columns={dayColumns} rows={costDays} loading={isLoading} getRowKey={(d) => d.date} />
              </section>

              <section aria-labelledby="version-heading" className="flex flex-col gap-3">
                <h2 id="version-heading" className="text-xl">
                  Token use by prompt version
                </h2>
                <DataTable
                  caption="Token use by prompt version"
                  columns={versionColumns}
                  rows={data.byPromptVersion}
                  loading={isLoading}
                  getRowKey={(v) => v.promptVersion || "none"}
                />
              </section>
            </>
          )}

          <DriftPanel />
        </>
      )}
    </div>
  );
}
