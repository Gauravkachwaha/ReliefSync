// Incremental parser for a text/event-stream body. Feed it decoded text chunks
// as they arrive; it calls onEvent({ event, data }) for each complete event and
// ignores comment lines (": ping").
export function createSseParser(onEvent) {
  let buffer = "";
  let event = "message";
  let data = [];

  const dispatch = () => {
    if (data.length > 0) {
      const raw = data.join("\n");
      let parsed = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Keep non-JSON data as text.
      }
      onEvent({ event, data: parsed });
    }
    event = "message";
    data = [];
  };

  return (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r\n|\n|\r/);
    buffer = lines.pop(); // the last piece may be an incomplete line

    for (const line of lines) {
      if (line === "") dispatch();
      else if (line.startsWith(":")) continue;
      else {
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
    }
  };
}

// Which cached queries a live event makes stale (TanStack Query key prefixes).
export const QUERY_KEYS_FOR_EVENT = {
  "offer.created": [["caseOffers"], ["volunteerOffers"], ["dashboard"]],
  "offer.expired": [["caseOffers"], ["volunteerOffers"], ["dashboard"]],
  "offer.cancelled": [["caseOffers"], ["volunteerOffers"], ["dashboard"]],
  "complaint.status_changed": [["needs"], ["dashboard"], ["superAdmin", "analytics"], ["superAdmin", "operations"]],
  "assignment.updated": [["assignments"], ["volunteers", "me"], ["dashboard"], ["needs"]],
  "escalation.opened": [["superAdmin", "escalations"], ["superAdmin", "systemHealth"], ["superAdmin", "analytics"]],
};

// Delay before reconnect attempt n (0-based): 1s, 2s, 4s ... capped at 30s, with jitter.
export const backoffMs = (attempt, random = Math.random) => {
  const base = Math.min(30000, 1000 * 2 ** attempt);
  return Math.round(base * (0.75 + random() * 0.5));
};
