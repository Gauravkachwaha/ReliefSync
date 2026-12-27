import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import Escalations from "../src/pages/admin/Escalations";
import { ToastProvider } from "../src/context/ToastContext";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PAGINATION = { page: 1, limit: 20, total: 1, totalPages: 1, hasMore: false };
const CITATION = "65a000000000000000000111";

const ESCALATION = {
  _id: "65a000000000000000000009",
  reason: "NO_ELIGIBLE_NGO",
  priority: "HIGH",
  status: "OPEN",
  message: "No eligible NGO is currently available for this case.",
  createdAt: "2026-12-27T10:00:00.000Z",
  complaintId: {
    _id: "65a000000000000000000010",
    complaintId: "RS-2001",
    category: "MEDICAL_SUPPORT",
    severity: "HIGH",
    locationHint: "Lucknow",
    originalText: "Two people need first aid.",
  },
};

const PROPOSAL = {
  id: "65a000000000000000000050",
  action: "REQUEST_CLARIFICATION",
  targetId: null,
  severity: null,
  rationale: "The report does not say how many people are affected.",
  citations: [CITATION],
  confidence: 0.72,
  status: "PENDING",
  expiresAt: "2099-01-01T00:00:00.000Z",
  actionOutcome: null,
  actionReason: null,
  reviewedAt: null,
  reviewNote: "",
  createdAt: "2026-12-27T10:05:00.000Z",
  trace: {
    stopReason: "FINAL",
    promptVersion: "triage-v2",
    modelCalls: 2,
    steps: [
      { index: 0, kind: "MODEL", name: "gpt-4o-mini", outcome: "OK", latencyMs: 0 },
      { index: 1, kind: "TOOL", name: "get_case", outcome: "OK", latencyMs: 0 },
    ],
  },
};

function stubApi({ proposals = [PROPOSAL], agentEnabled = true, decideBody } = {}) {
  const calls = [];
  const fetchMock = vi.fn(async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || "GET", body: options.body });

    if (String(url).includes("/agent-proposals/") && options.method === "PATCH") {
      return json({ success: true, data: { ...PROPOSAL, status: "APPROVED", actionOutcome: "APPLIED", ...decideBody } });
    }
    if (String(url).includes("/agent-proposals")) {
      return json({ success: true, data: { agentEnabled, proposals } });
    }
    return json({ success: true, data: [ESCALATION], pagination: PAGINATION });
  });

  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <Escalations />
      </ToastProvider>
    </QueryClientProvider>,
  );

async function openFirstEscalation(user) {
  // The table and its compact layout both render the message; the first match is the row.
  const [firstMatch] = await screen.findAllByText(ESCALATION.message);
  await user.click(firstMatch);
  return screen.findByRole("region", { name: "Agent proposal" });
}

describe("escalation agent proposal card", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the proposed action, rationale, citation and a collapsible trace", async () => {
    stubApi();
    const user = userEvent.setup();
    renderPage();

    const card = await openFirstEscalation(user);

    expect(within(card).getByText("Ask the citizen for more detail")).toBeTruthy();
    expect(within(card).getByText(PROPOSAL.rationale)).toBeTruthy();
    expect(within(card).getByText(CITATION)).toBeTruthy();
    expect(within(card).getByText(/Tool trace: 2 steps/)).toBeTruthy();
    expect(within(card).getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(within(card).getByRole("button", { name: "Reject" })).toBeTruthy();
  });

  it("explains when the agent is disabled and offers no decision", async () => {
    stubApi({ proposals: [], agentEnabled: false });
    const user = userEvent.setup();
    renderPage();

    const card = await openFirstEscalation(user);

    expect(within(card).getByText(/The triage agent is disabled/)).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Approve" })).toBeNull();
    expect(within(card).getByRole("button", { name: "Run triage again" }).disabled).toBe(true);
  });

  it("approval waits for confirmation, then sends the decision", async () => {
    const { calls } = stubApi();
    const user = userEvent.setup();
    renderPage();

    const card = await openFirstEscalation(user);
    await user.click(within(card).getByRole("button", { name: "Approve" }));

    // The escalation sheet is also a dialog, so find the confirmation by its own title.
    const title = await screen.findByText("Approve this proposal?");
    const dialog = title.closest("[role=\"dialog\"], [role=\"alertdialog\"]");
    expect(dialog).toBeTruthy();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);

    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    const patch = await vi.waitFor(() => {
      const found = calls.find((call) => call.method === "PATCH");
      expect(found).toBeTruthy();
      return found;
    });
    expect(patch.url).toMatch(/\/super-admin\/escalations\/65a000000000000000000009\/agent-proposals\/65a000000000000000000050$/);
    expect(JSON.parse(patch.body)).toMatchObject({ decision: "APPROVE" });
  });
});
