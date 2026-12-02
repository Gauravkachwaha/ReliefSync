import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReportComplaint from "../src/pages/public/ReportComplaint";
import { ToastProvider } from "../src/context/ToastContext";
import { validateReport } from "../src/utils/reportValidation";
import { stepsForStatus } from "../src/utils/complaintStages";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter>
          <ReportComplaint />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );

const DRAFT_KEY = "reliefsync:report-draft";

describe("validateReport", () => {
  it("requires at least 5 characters of text", () => {
    expect(validateReport({ text: "  hi ", location: "" }).text).toMatch(/at least 5/);
    expect(validateReport({ text: "water needed", location: "" })).toEqual({});
  });

  it("caps text at 5000 and location at 300 characters", () => {
    expect(validateReport({ text: "a".repeat(5001), location: "" }).text).toMatch(/5000/);
    expect(validateReport({ text: "water needed", location: "x".repeat(301) }).location).toMatch(/300/);
  });
});

describe("stepsForStatus", () => {
  it("marks earlier stages done and the current stage current", () => {
    const steps = stepsForStatus("NGO_ACCEPTED");
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "done", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("shows a resolved case as fully done", () => {
    expect(stepsForStatus("RESOLVED").every((s) => s.state === "done")).toBe(true);
  });

  it("stops a blocked report at the checking stage", () => {
    const steps = stepsForStatus("BLOCKED");
    expect(steps[1].state).toBe("blocked");
    expect(steps[2].state).toBe("upcoming");
  });
});

describe("ReportComplaint page", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows a validation message instead of sending a too-short report", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /send report/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/at least 5 characters/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("autosaves a draft and restores it with a notice after a reload", async () => {
    const user = userEvent.setup();
    const first = renderPage();
    await user.type(screen.getByLabelText(/what happened/i), "Flood water is rising");
    expect(JSON.parse(sessionStorage.getItem(DRAFT_KEY)).text).toBe("Flood water is rising");
    first.unmount();

    renderPage();

    expect(screen.getByLabelText(/what happened/i)).toHaveValue("Flood water is rising");
    expect(screen.getByText(/we restored the report/i)).toBeInTheDocument();
  });

  it("'Start over' discards the restored draft", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ text: "old draft text", location: "" }));
    renderPage();

    await user.click(screen.getByRole("button", { name: /start over/i }));

    expect(screen.getByLabelText(/what happened/i)).toHaveValue("");
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("keeps the text and the draft when sending fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(json(503, { message: "Service busy" }));
    renderPage();
    await user.type(screen.getByLabelText(/what happened/i), "Need food for 20 people");

    await user.click(screen.getByRole("button", { name: /send report/i }));

    expect(await screen.findByText(/we could not send your report/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/what happened/i)).toHaveValue("Need food for 20 people");
    expect(sessionStorage.getItem(DRAFT_KEY)).not.toBeNull();
  });

  it("shows the ID and token on success and clears the draft", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(json(201, { success: true, data: { complaintId: "RS-ABC123456789", trackingToken: "tok-secret-123", status: "NGOS_NOTIFIED", message: "Sent." } }));
    renderPage();
    await user.type(screen.getByLabelText(/what happened/i), "Need food for 20 people");

    await user.click(screen.getByRole("button", { name: /send report/i }));

    expect(await screen.findByText("RS-ABC123456789")).toBeInTheDocument();
    expect(screen.getByText("tok-secret-123")).toBeInTheDocument();
    expect(screen.getByText(/save these now/i)).toBeInTheDocument();
    await waitFor(() => expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ text: "Need food for 20 people", sourceType: "TEXT" });
  });

  describe("opt-in location", () => {
    const geo = (impl) => vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: impl } });

    it("reads nothing until asked, then sends the point with the report", async () => {
      const user = userEvent.setup();
      const getCurrentPosition = vi.fn((ok) => ok({ coords: { latitude: 28.613912, longitude: 77.209045, accuracy: 18.4 } }));
      geo(getCurrentPosition);
      fetchMock.mockResolvedValue(json(201, { success: true, data: { complaintId: "RS-1", trackingToken: "t", status: "NGOS_NOTIFIED" } }));
      renderPage();
      expect(getCurrentPosition).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: /share my current location/i }));
      expect(await screen.findByText(/your location will be shared/i)).toBeInTheDocument();
      await user.type(screen.getByLabelText(/what happened/i), "Need food for 20 people");
      await user.click(screen.getByRole("button", { name: /send report/i }));

      await screen.findByText("RS-1");
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ latitude: 28.61391, longitude: 77.20905, locationAccuracyM: 18 });
    });

    it("can be withdrawn before sending", async () => {
      const user = userEvent.setup();
      geo((ok) => ok({ coords: { latitude: 1, longitude: 2, accuracy: 10 } }));
      fetchMock.mockResolvedValue(json(201, { success: true, data: { complaintId: "RS-2", trackingToken: "t", status: "NGOS_NOTIFIED" } }));
      renderPage();

      await user.click(screen.getByRole("button", { name: /share my current location/i }));
      await user.click(await screen.findByRole("button", { name: /stop sharing my location/i }));
      await user.type(screen.getByLabelText(/what happened/i), "Need food for 20 people");
      await user.click(screen.getByRole("button", { name: /send report/i }));

      await screen.findByText("RS-2");
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("latitude");
    });

    it("explains a denied permission and still allows sending", async () => {
      const user = userEvent.setup();
      geo((_ok, fail) => fail({ code: 1 }));
      renderPage();

      await user.click(screen.getByRole("button", { name: /share my current location/i }));

      expect(await screen.findByText(/permission was denied/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /send report/i })).toBeEnabled();
    });
  });
});
