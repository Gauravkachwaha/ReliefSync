// Shared query timing. "Live" queues (offers, escalations, review queues) are
// worth polling because someone is waiting on them; polling pauses while the
// tab is hidden. Everything else keeps the app-wide defaults.
export const LIVE_QUEUE = {
  refetchInterval: 30_000,
  staleTime: 10_000,
  refetchIntervalInBackground: false,
};
