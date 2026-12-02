import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../services/api";
import { QUERY_KEYS_FOR_EVENT, backoffMs, createSseParser } from "../utils/sse";

/**
 * Keeps the signed-in app fresh: opens the event stream, invalidates the
 * queries each event affects, reconnects with backoff, and refetches everything
 * after a reconnect so no update is missed while disconnected. If the stream is
 * unavailable the polling intervals on the live queues still apply.
 */
export function useLiveEvents(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();
    let timer = null;
    let attempt = 0;
    let hasConnected = false;

    const handle = ({ event }) => {
      if (event === "ready") {
        attempt = 0;
        // Anything that changed while we were away.
        if (hasConnected) queryClient.invalidateQueries();
        hasConnected = true;
        return;
      }
      for (const key of QUERY_KEYS_FOR_EVENT[event] || []) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    };

    const connect = async () => {
      try {
        const res = await api.events.openStream(controller.signal);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        const feed = createSseParser(handle);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          feed(decoder.decode(value, { stream: true }));
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        // 401 after a failed refresh logs the user out elsewhere; stop trying then.
        if (error?.status === 401) return;
      }

      if (controller.signal.aborted) return;
      timer = setTimeout(connect, backoffMs(attempt));
      attempt += 1;
    };

    connect();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [enabled, queryClient]);
}

export default useLiveEvents;
