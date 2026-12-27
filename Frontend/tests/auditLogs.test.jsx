import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuditLogs from "../src/pages/admin/AuditLogs";

const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

const PAGINATION = { page: 1, limit: 30, total: 2, totalPages: 1, hasMore: false };

const RULE_RUN = {
  _id: "r1",
  createdAt: "2026-12-27T10:00:00.000Z",
  agentType: "SPAM",
  status: "SUCCESS",
  decisionSummary: "Allowed by rules",
  complaintId: { complaintId: "RS-1001" },
};

const TRACE_RUN = {
  _id: "r2",
  createdAt: "2026-12-27T11:00:00.000Z",
  kind: "LLM_AGENT",
  agentType: "ESCALATION_TRIAGE",
  agentName: "escalation_triage",
  promptVersion: "triage-v1",
  status: "SUCCESS",
  stopReason: "FINAL",
  decisionSummary: "",
  complaintId: null,
  usage: { inputTokens: 900, outputTokens: 60, modelCalls: 2 },
  steps: [
    { index: 0, kind: "MODEL", name: "gpt-4o-mini", outcome: "OK" },
    { index: 1, kind: "TOOL", name: "get_escalation_case", outcome: "OK" },
    { index: 1, kind: "MODEL", name: "gpt-4o-mini", outcome: "OK" },
  ],
};

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuditLogs />
    </QueryClientProvider>,
  );

describe("audit logs agent runs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the agent name, prompt version, stop reason and trace for LLM runs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ success: true, data: { notifications: [], agentRuns: [RULE_RUN, TRACE_RUN] }, pagination: { notifications: PAGINATION, agentRuns: PAGINATION } })),
    );

    renderPage();
    await userEvent.click(screen.getByRole("radio", { name: "Agent runs" }));

    expect((await screen.findAllByText("escalation_triage")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("triage-v1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Stopped: FINAL").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2 model calls · 960 tokens").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/get_escalation_case ok/).length).toBeGreaterThan(0);
  });

  it("keeps rule-log rows showing their agent type and decision, with no trace", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ success: true, data: { notifications: [], agentRuns: [RULE_RUN] }, pagination: { notifications: PAGINATION, agentRuns: PAGINATION } })),
    );

    renderPage();
    await userEvent.click(screen.getByRole("radio", { name: "Agent runs" }));

    expect((await screen.findAllByText("SPAM")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Allowed by rules").length).toBeGreaterThan(0);
    expect(screen.queryByText(/model calls/)).toBeNull();
  });
});
