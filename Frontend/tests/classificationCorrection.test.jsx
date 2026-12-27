import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Escalations from "../src/pages/admin/Escalations";
import { ToastProvider } from "../src/context/ToastContext";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ESCALATION = {
  _id: "esc1",
  reason: "NO_ELIGIBLE_NGO",
  priority: "URGENT",
  status: "OPEN",
  message: "No NGO could take this case",
  createdAt: "2026-12-28T10:00:00.000Z",
  complaintId: {
    _id: "64b000000000000000000001",
    complaintId: "RS-1001",
    originalText: "Flood water in our lane",
    locationHint: "Gomti Nagar",
    category: "FOOD_RELIEF",
    severity: "HIGH",
  },
};

const PAGINATION = { page: 1, limit: 20, total: 1, totalPages: 1, hasMore: false };

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <ToastProvider>
        <Escalations />
      </ToastProvider>
    </QueryClientProvider>,
  );

const patchCalls = (fetchMock) => fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH");

describe("classification correction on the escalation sheet", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn(async (url, init) => {
      if (init?.method === "PATCH") {
        return json(200, { success: true, message: "Classification updated", data: {} });
      }
      // The proposal card on the same sheet asks for proposals; none exist in this test.
      if (String(url).includes("/agent-proposals")) {
        return json(200, { success: true, data: { agentEnabled: false, proposals: [] } });
      }
      return json(200, { success: true, data: [ESCALATION], pagination: PAGINATION });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  const openSheet = async (user) => {
    renderPage();
    // DataTable renders each row for both table and card layouts.
    await user.click((await screen.findAllByText("RS-1001"))[0]);
    return screen.findByRole("button", { name: /save correction/i });
  };

  it("starts with the current values and keeps save disabled until something changes", async () => {
    const user = userEvent.setup();

    const save = await openSheet(user);

    expect(screen.getByLabelText("Category")).toHaveValue("FOOD_RELIEF");
    expect(screen.getByLabelText("Severity")).toHaveValue("HIGH");
    expect(save).toBeDisabled();
  });

  it("asks for a written reason before lowering severity and sends nothing", async () => {
    const user = userEvent.setup();
    const save = await openSheet(user);

    await user.selectOptions(screen.getByLabelText("Severity"), "LOW");
    await user.click(save);

    expect(await screen.findByText("Lowering severity needs a written reason.")).toBeInTheDocument();
    expect(patchCalls(fetchMock)).toHaveLength(0);
  });

  it("sends the new severity and the stored reason when severity is lowered", async () => {
    const user = userEvent.setup();
    const save = await openSheet(user);

    await user.selectOptions(screen.getByLabelText("Severity"), "LOW");
    await user.type(screen.getByLabelText(/why is the severity going down/i), "Confirmed by phone, minor leak");
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    const [url, init] = patchCalls(fetchMock)[0];
    expect(url).toMatch(/\/super-admin\/complaints\/64b000000000000000000001\/classification$/);
    expect(JSON.parse(init.body)).toEqual({ severity: "LOW", reason: "Confirmed by phone, minor leak" });
  });

  it("needs no reason to raise severity, and sends only what changed", async () => {
    const user = userEvent.setup();
    const save = await openSheet(user);

    await user.selectOptions(screen.getByLabelText("Severity"), "CRITICAL");
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    expect(JSON.parse(patchCalls(fetchMock)[0][1].body)).toEqual({ severity: "CRITICAL" });
    expect(screen.queryByLabelText(/why is the severity going down/i)).not.toBeInTheDocument();
  });

  it("sends the category when only the category changes", async () => {
    const user = userEvent.setup();
    const save = await openSheet(user);

    await user.selectOptions(screen.getByLabelText("Category"), "SHELTER_SUPPORT");
    await user.click(save);

    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    expect(JSON.parse(patchCalls(fetchMock)[0][1].body)).toEqual({ category: "SHELTER_SUPPORT" });
  });
});
