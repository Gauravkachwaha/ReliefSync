import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TrackComplaint from "../src/pages/public/TrackComplaint";
import { ToastProvider } from "../src/context/ToastContext";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function trackedBody(overrides) {
  return {
    success: true,
    data: {
      complaintId: "RS-ABC123",
      status: "NEEDS_CLARIFICATION",
      locationHint: "Lucknow",
      needsClarification: true,
      clarificationQuestions: ["Which area are you in?"],
      clarificationLanguage: null,
      feedback: null,
      ...overrides,
    },
  };
}

function renderTrack() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={["/track?id=RS-ABC123"]}>
          <TrackComplaint />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function lookUp(user) {
  await user.type(screen.getByLabelText(/private tracking token/i), "a".repeat(64));
  await user.click(screen.getByRole("button", { name: /track|find|check|look/i }));
}

describe("clarification questions on the tracking page", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the questions in the citizen's language", async () => {
    fetchMock.mockResolvedValue(
      json(200, trackedBody({ clarificationQuestions: ["कौन सा इलाका है?"], clarificationLanguage: "hi" })),
    );
    const user = userEvent.setup();
    renderTrack();

    await lookUp(user);

    const list = await screen.findByRole("list", { name: /questions about your report/i });
    expect(list).toHaveAttribute("lang", "hi");
    expect(screen.getByText("कौन सा इलाका है?")).toBeInTheDocument();
  });

  it("uses English for English and Hinglish questions", async () => {
    fetchMock.mockResolvedValue(
      json(200, trackedBody({ clarificationQuestions: ["How many people need help?"], clarificationLanguage: "hinglish" })),
    );
    const user = userEvent.setup();
    renderTrack();

    await lookUp(user);

    const list = await screen.findByRole("list", { name: /questions about your report/i });
    expect(list).toHaveAttribute("lang", "en");
  });

  it("shows no question list once the complaint has moved on", async () => {
    fetchMock.mockResolvedValue(json(200, trackedBody({ status: "READY_FOR_ROUTING", clarificationQuestions: [] })));
    const user = userEvent.setup();
    renderTrack();

    await lookUp(user);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("list", { name: /questions about your report/i })).not.toBeInTheDocument();
  });
});
