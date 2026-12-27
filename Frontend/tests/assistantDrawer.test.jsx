import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantDrawer } from "../src/components/domain/AssistantDrawer";

const CASE_ID = "65a000000000000000000001";
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const answer = (content, citedCaseIds = [], conversationId = "65b000000000000000000002") => ({
  success: true,
  data: {
    conversationId,
    message: { role: "assistant", content, citedCaseIds, createdAt: "2026-12-28T00:00:00.000Z" },
  },
});

function renderDrawer() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <AssistantDrawer isOpen onClose={() => {}} />
    </QueryClientProvider>,
  );
}

const sentBody = (fetchMock, call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

describe("NGO assistant drawer", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("states what the assistant can see and cannot change", () => {
    renderDrawer();

    expect(screen.getByText(/answers use only your ngo's cases/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot change anything/i)).toBeInTheDocument();
  });

  it("sends a question and shows the answer with the cases it cites", async () => {
    fetchMock.mockResolvedValue(json(200, answer("One case needs a volunteer.", [CASE_ID])));
    const user = userEvent.setup();
    renderDrawer();

    await user.type(screen.getByLabelText(/your question/i), "Which cases need volunteers?");
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(await screen.findByText("One case needs a volunteer.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: /cases cited/i })).toHaveTextContent(CASE_ID);
    expect(sentBody(fetchMock)).toEqual({ message: "Which cases need volunteers?" });
  });

  it("continues the same conversation on a follow-up question", async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, answer("First answer.", [], "65b000000000000000000002")))
      .mockResolvedValueOnce(json(200, answer("Follow-up answer.", [], "65b000000000000000000002")));
    const user = userEvent.setup();
    renderDrawer();

    await user.type(screen.getByLabelText(/your question/i), "First question");
    await user.click(screen.getByRole("button", { name: /send/i }));
    await screen.findByText("First answer.");

    await user.type(screen.getByLabelText(/your question/i), "Second question");
    await user.click(screen.getByRole("button", { name: /send/i }));
    await screen.findByText("Follow-up answer.");

    expect(sentBody(fetchMock, 1)).toEqual({ message: "Second question", conversationId: "65b000000000000000000002" });
  });

  it("shows an unavailable message and returns the question to the box", async () => {
    fetchMock.mockResolvedValue(json(503, { success: false, code: "DEPENDENCY_UNAVAILABLE", message: "Internal Server Error" }));
    const user = userEvent.setup();
    renderDrawer();

    await user.type(screen.getByLabelText(/your question/i), "Are there any offers?");
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/assistant unavailable/i);
    expect(screen.getByLabelText(/your question/i)).toHaveValue("Are there any offers?");
    expect(screen.queryByText("Are there any offers?", { selector: "p" })).not.toBeInTheDocument();
  });

  it("keeps Send disabled until there is a question", () => {
    renderDrawer();

    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });
});
