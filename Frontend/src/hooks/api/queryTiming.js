// Shared query timing. "Live" queues (offers, escalations, review queues) are
// worth polling because someone is waiting on them; polling pauses while the
// tab is hidden. Everything else keeps the app-wide defaults.
export const LIVE_QUEUE = {
  refetchInterval: 30_000,
  staleTime: 10_000,
  refetchIntervalInBackground: false,
};

// Data that rarely changes (public NGO directory, the signed-in NGO's profile):
// serve from cache for five minutes. Mutations still invalidate it explicitly.
export const REFERENCE = {
  staleTime: 5 * 60_000,
};

// Dashboard numbers: fresh enough for a glance, refreshed once a minute while visible.
export const SUMMARY = {
  staleTime: 30_000,
  refetchInterval: 60_000,
  refetchIntervalInBackground: false,
};
