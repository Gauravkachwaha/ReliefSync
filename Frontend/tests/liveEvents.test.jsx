import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLiveEvents } from "../src/hooks/useLiveEvents";
import { backoffMs, createSseParser } from "../src/utils/sse";

const encoder = new TextEncoder();

// A controllable streaming response.
const makeStream = () => {
  let controller;
  const body = new ReadableStream({ start: (c) => (controller = c) });
  return {
    response: new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    send: (text) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
  };
};

describe("createSseParser", () => {
  it("parses named events with JSON data and ignores comments", () => {
    const events = [];
    const feed = createSseParser((e) => events.push(e));

    feed(": ping\n\nevent: offer.created\ndata: {\"offerId\":\"1\"}\n\n");

    expect(events).toEqual([{ event: "offer.created", data: { offerId: "1" } }]);
  });

  it("handles events split across chunks and CRLF line endings", () => {
    const events = [];
    const feed = createSseParser((e) => events.push(e));

    feed("event: ready\r\nda");
    feed("ta: {\"ok\":true}\r\n");
    feed("\r\n");

    expect(events).toEqual([{ event: "ready", data: { ok: true } }]);
  });

  it("joins multi-line data and defaults the event name to message", () => {
    const events = [];
    createSseParser((e) => events.push(e))("data: a\ndata: b\n\n");
    expect(events).toEqual([{ event: "message", data: "a\nb" }]);
  });

  it("does not dispatch an event that has no data", () => {
    const events = [];
    createSseParser((e) => events.push(e))("event: x\n\n");
    expect(events).toEqual([]);
  });
});

describe("backoffMs", () => {
  it("doubles up to a 30 second cap with jitter", () => {
    const mid = () => 0.5; // jitter factor 1.0
    expect([0, 1, 2, 3].map((n) => backoffMs(n, mid))).toEqual([1000, 2000, 4000, 8000]);
    expect(backoffMs(20, mid)).toBe(30000);
    expect(backoffMs(0, () => 0)).toBe(750);
    expect(backoffMs(0, () => 1)).toBe(1250);
  });
});

describe("useLiveEvents", () => {
  let fetchMock;
  let queryClient;
  let invalidate;

  const wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

  beforeEach(() => {
    localStorage.setItem("reliefsync_token", "tok");
    queryClient = new QueryClient();
    invalidate = vi.spyOn(queryClient, "invalidateQueries");
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("opens the stream with the bearer token in a header", async () => {
    const stream = makeStream();
    fetchMock.mockResolvedValue(stream.response);

    const { unmount } = renderHook(() => useLiveEvents(), { wrapper });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/events\/stream$/);
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer tok");
    unmount();
  });

  it("invalidates the queries an event affects", async () => {
    const stream = makeStream();
    fetchMock.mockResolvedValue(stream.response);
    const { unmount } = renderHook(() => useLiveEvents(), { wrapper });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    stream.send('event: ready\ndata: {}\n\nevent: offer.created\ndata: {"offerId":"1"}\n\n');

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["caseOffers"] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["volunteerOffers"] });
    // The first connection does not blanket-refetch everything.
    expect(invalidate).not.toHaveBeenCalledWith();
    unmount();
  });

  it("reconnects with backoff and refetches everything after a reconnect", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const first = makeStream();
    const second = makeStream();
    fetchMock.mockResolvedValueOnce(first.response).mockResolvedValueOnce(second.response);
    const { unmount } = renderHook(() => useLiveEvents(), { wrapper });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    first.send("event: ready\ndata: {}\n\n");

    first.end(); // connection drops
    await vi.advanceTimersByTimeAsync(2000);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    second.send("event: ready\ndata: {}\n\n");

    await vi.waitFor(() => expect(invalidate).toHaveBeenCalledWith());
    unmount();
  });

  it("stops and does not reconnect after unmount", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const stream = makeStream();
    fetchMock.mockResolvedValue(stream.response);
    const { unmount } = renderHook(() => useLiveEvents(), { wrapper });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    unmount();
    stream.end();
    await vi.advanceTimersByTimeAsync(60000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does nothing when disabled", () => {
    renderHook(() => useLiveEvents(false), { wrapper });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
