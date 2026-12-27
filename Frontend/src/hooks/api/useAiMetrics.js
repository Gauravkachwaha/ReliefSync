import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { SUMMARY } from "./queryTiming";

const DAY_MS = 24 * 60 * 60 * 1000;

// The window ends at fetch time, not when the range was picked, so the
// periodic refresh keeps the newest calls in view.
export function useAiMetrics(days) {
  return useQuery({
    queryKey: ["superAdmin", "aiMetrics", days],
    queryFn: async () => {
      const to = new Date();
      const from = new Date(to.getTime() - days * DAY_MS);
      return (await api.superAdmin.getAiMetrics({ from: from.toISOString(), to: to.toISOString() })).data;
    },
    ...SUMMARY,
  });
}

// Daily drift windows, newest first, with the thresholds they were judged against.
export function useModelHealth(limit = 14) {
  return useQuery({
    queryKey: ["superAdmin", "modelHealth", limit],
    queryFn: async () => (await api.superAdmin.getModelHealth(limit)).data,
    ...SUMMARY,
  });
}
