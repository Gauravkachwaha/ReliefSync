import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AiQuality from "../src/pages/admin/AiQuality";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const METRICS = {
  range: { from: "2026-12-21T00:00:00.000Z", to: "2026-12-28T00:00:00.000Z" },
  totals: {
    calls: 3,
    inputTokens: 300,
    outputTokens: 60,
    costUsd: 0.003,
    costedCalls: 2,
    fallbacks: 1,
    fallbackRate: 0.3333,
  },
  latency: { p50Ms: 200, p95Ms: 900, samples: 3 },
  costPerDay: [{ date: "2026-12-27", calls: 3, inputTokens: 300, outputTokens: 60, costUsd: 0.003 }],
  byPromptVersion: [
    { promptVersion: "extraction-v1", calls: 2, inputTokens: 100, outputTokens: 20 },
    { promptVersion: null, calls: 1, inputTokens: 200, outputTokens: 40 },
  ],
};

const EMPTY = {
  range: METRICS.range,
  totals: { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: null, costedCalls: 0, fallbacks: 0, fallbackRate: null },
  latency: { p50Ms: null, p95Ms: null, samples: 0 },
  costPerDay: [],
  byPromptVersion: [],
};

const THRESHOLDS = { fallbackRate: 0.3, disagreementRate: 0.4, correctionRate: 0.3, psi: 0.25 };

const DRIFT = {
  snapshots: [
    {
      windowKey: "2026-12-27",
      sampleCount: 40,
      sampleCapped: false,
      aiCalls: 100,
      fallbackRate: 0.1,
      ruleMlCategoryDisagreementRate: 0.2,
      correctionRate: 0.1,
      psiCategory: 0.4,
      psiSeverity: 0.05,
    },
    {
      windowKey: "2026-12-26",
      sampleCount: 10,
      sampleCapped: false,
      aiCalls: 10,
      fallbackRate: 0.9,
      ruleMlCategoryDisagreementRate: 0.9,
      correctionRate: null,
      psiCategory: null,
      psiSeverity: null,
    },
  ],
  thresholds: THRESHOLDS,
  minSamples: 30,
};

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AiQuality />
    </QueryClientProvider>,
  );

// The page calls two endpoints. Each test sets what they return; the metrics reply can fail on demand.
const serve = ({ metrics = METRICS, metricsStatus = 200, drift = DRIFT } = {}) =>
  vi.fn(async (url) => {
    if (url.includes("/model-health")) return json(200, { success: true, data: drift });
    return json(metricsStatus, metricsStatus === 200 ? { success: true, data: metrics } : { success: false, message: "boom" });
  });

const metricsCalls = (fetchMock) => fetchMock.mock.calls.filter(([url]) => url.includes("/ai-metrics"));

describe("AI quality page", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = serve();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("shows totals, fallback rate and latency from the metrics endpoint", async () => {
    renderPage();

    expect(await screen.findByText("33.3%")).toBeInTheDocument();
    expect(screen.getByText("1 answered by rules")).toBeInTheDocument();
    // Shown in the stat tile and again in the per-day table.
    expect(screen.getAllByText("$0.0030").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("list", { name: /latency in milliseconds/i })).toBeInTheDocument();
    expect(screen.getByText("200 ms")).toBeInTheDocument();
    expect(screen.getByText("900 ms")).toBeInTheDocument();
  });

  it("labels calls without a prompt version as rule-based or local", async () => {
    renderPage();

    // Each row is rendered for both table and card layouts, so match all of them.
    expect((await screen.findAllByText("extraction-v1")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rule-based or local model").length).toBeGreaterThan(0);
  });

  it("says cost is partly unknown when some calls had no price", async () => {
    renderPage();

    expect(await screen.findByText(/cost is partly unknown/i)).toBeInTheDocument();
    expect(screen.getByText("Some calls have no price")).toBeInTheDocument();
  });

  it("shows an empty state when the range has no calls", async () => {
    fetchMock = serve({ metrics: EMPTY });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(await screen.findByText("No AI calls in this range")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /latency/i })).not.toBeInTheDocument();
  });

  it("shows an error state with retry when the metrics request fails", async () => {
    const user = userEvent.setup();
    fetchMock = serve({ metricsStatus: 500 });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(await screen.findByText(/ai metrics are unavailable/i)).toBeInTheDocument();

    fetchMock = serve();
    vi.stubGlobal("fetch", fetchMock);
    await user.click(screen.getByRole("button", { name: /try again|retry/i }));

    await waitFor(() => expect(screen.getByText("33.3%")).toBeInTheDocument());
  });

  it("requests a bounded range ending now when the page loads", async () => {
    renderPage();
    await screen.findByText("33.3%");

    const url = new URL(metricsCalls(fetchMock)[0][0]);
    expect(url.pathname).toMatch(/\/super-admin\/ai-metrics$/);
    const span = new Date(url.searchParams.get("to")) - new Date(url.searchParams.get("from"));
    expect(span).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("refetches with a 30-day window when the range changes", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("33.3%");

    await user.click(screen.getByRole("radio", { name: "30 days" }));

    await waitFor(() => expect(metricsCalls(fetchMock)).toHaveLength(2));
    const url = new URL(metricsCalls(fetchMock)[1][0]);
    const span = new Date(url.searchParams.get("to")) - new Date(url.searchParams.get("from"));
    expect(span).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it("marks drift figures above their limit and says when a day had too few samples", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: /model drift, by day/i })).toBeInTheDocument();
    // The table fills in once the drift request resolves, so wait for a row value.
    // PSI 0.4 is above the 0.25 limit on the first day.
    expect((await screen.findAllByText("0.400")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/above limit/).length).toBeGreaterThan(0);
    // The second day has 10 samples against a minimum of 30, so it is not judged.
    expect(screen.getAllByText("too few samples").length).toBeGreaterThan(0);
  });

  it("explains that no drift checks have run yet", async () => {
    fetchMock = serve({ drift: { snapshots: [], thresholds: THRESHOLDS, minSamples: 30 } });
    vi.stubGlobal("fetch", fetchMock);

    renderPage();

    expect(await screen.findByText("No drift checks yet")).toBeInTheDocument();
  });
});
