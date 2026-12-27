import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SituationReports from "../src/pages/admin/SituationReports";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const REPORT_ID = "65c000000000000000000001";

const listBody = {
  success: true,
  count: 1,
  data: [
    {
      _id: REPORT_ID,
      windowStart: "2026-12-27T00:00:00.000Z",
      windowEnd: "2026-12-28T00:00:00.000Z",
      status: "READY",
      narrative: { headline: "A steady day for relief cases" },
      generatedAt: "2026-12-28T00:15:00.000Z",
    },
  ],
  pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
};

const detailBody = {
  success: true,
  data: {
    _id: REPORT_ID,
    windowStart: "2026-12-27T00:00:00.000Z",
    windowEnd: "2026-12-28T00:00:00.000Z",
    status: "READY",
    metrics: { "complaints.received": 4, "ai.fallback_rate": 0.25 },
    narrative: {
      headline: "A steady day for relief cases",
      sections: [
        {
          title: "Intake",
          body: "Fewer new cases than usual.",
          metricKeys: ["complaints.received", "ai.fallback_rate", "stuck.total"],
        },
      ],
      focus: ["Check the cases waiting for clarification."],
    },
    generatedAt: "2026-12-28T00:15:00.000Z",
  },
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <MemoryRouter>
        <SituationReports />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// Answers by request: a POST generates, a detail URL reads one report, and the bare path lists them.
function serve({ list = json(200, listBody), detail = json(200, detailBody), generate = json(202, { success: true, status: "QUEUED" }) } = {}) {
  return vi.fn(async (url, options = {}) => {
    if (options.method === "POST") return generate;
    if (url.includes("/super-admin/sitreps/")) return detail;
    return list;
  });
}

describe("situation report page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", serve());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the headline, sections and figures taken from the stored metrics", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "A steady day for relief cases" })).toBeInTheDocument();
    expect(screen.getByText("Fewer new cases than usual.")).toBeInTheDocument();
    expect(screen.getByText("4", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("25.0%", { selector: "dd" })).toBeInTheDocument();
  });

  it("says No data for a figure the report does not carry, rather than inventing one", async () => {
    renderPage();

    await screen.findByRole("heading", { name: "A steady day for relief cases" });
    const missing = screen.getByText("Stuck · total").closest("div");
    expect(missing).toHaveTextContent("No data");
  });

  it("shows the empty state when no report exists yet", async () => {
    vi.stubGlobal("fetch", serve({ list: json(200, { ...listBody, data: [], pagination: { ...listBody.pagination, total: 0 } }) }));
    renderPage();

    expect(await screen.findByText("No reports yet")).toBeInTheDocument();
  });

  it("shows an error state when the list cannot be loaded", async () => {
    vi.stubGlobal("fetch", serve({ list: json(500, { success: false, message: "boom" }) }));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Situation reports are unavailable");
  });

  it("queues a report when Generate now is pressed", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "A steady day for relief cases" });

    await user.click(screen.getByRole("button", { name: /generate now/i }));

    expect(await screen.findByText("Report queued")).toBeInTheDocument();
  });

  it("says the agent is unavailable when generation is refused with 503", async () => {
    vi.stubGlobal(
      "fetch",
      serve({ generate: json(503, { success: false, code: "DEPENDENCY_UNAVAILABLE", message: "Internal Server Error" }) }),
    );
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "A steady day for relief cases" });

    await user.click(screen.getByRole("button", { name: /generate now/i }));

    expect(await screen.findByText("Report unavailable")).toBeInTheDocument();
  });
});
